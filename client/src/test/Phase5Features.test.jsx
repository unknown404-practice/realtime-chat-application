import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { ChatProvider, useChat } from '../context/ChatContext.jsx';
import { conversationsApi } from '../api/chatApi.js';

const mockSocket = {
  emit: vi.fn(),
  on: vi.fn(),
  off: vi.fn(),
  once: vi.fn(),
  connected: true,
};

vi.mock('../context/AuthContext.jsx', () => ({
  useAuth: () => ({ user: { _id: 'u1', name: 'Alice' }, isAuthenticated: true }),
}));

vi.mock('../context/SocketContext.jsx', () => ({
  useSocket: () => ({ socket: mockSocket, connectionStatus: 'connected' }),
}));

describe('Phase 5: Optimistic outbox reconciliation & document.title unread count', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    document.title = 'NEOCHAT';
    vi.spyOn(conversationsApi, 'list').mockResolvedValue({
      conversations: [
        { _id: 'c1', type: 'direct', members: [{ _id: 'u1', name: 'Alice' }, { _id: 'u2', name: 'Bob' }], unreadCount: 3 },
      ],
    });
    vi.spyOn(conversationsApi, 'getMessages').mockResolvedValue({
      messages: [],
      hasMore: false,
      nextCursor: null,
    });
    vi.spyOn(conversationsApi, 'markRead').mockResolvedValue({});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('reconciles optimistic sending message into persisted message without duplicate', async () => {
    mockSocket.emit.mockImplementation((event, payload, ack) => {
      if (event === 'message:send' && typeof ack === 'function') {
        ack({
          ok: true,
          message: {
            _id: 'm-real-1',
            conversation: 'c1',
            sender: { _id: 'u1', name: 'Alice' },
            text: payload.text,
            clientTempId: payload.clientTempId,
            createdAt: new Date().toISOString(),
          },
        });
      }
    });

    const wrapper = ({ children }) => <ChatProvider>{children}</ChatProvider>;
    const { result } = renderHook(() => useChat(), { wrapper });

    await act(async () => {
      await result.current.openConversation('c1');
    });

    await act(async () => {
      await result.current.sendTextMessage('c1', 'Optimistic msg');
    });

    const msgs = result.current.messages;
    expect(msgs).toHaveLength(1);
    expect(msgs[0]._id).toBe('m-real-1');
    expect(msgs[0].status).toBeUndefined();
  });

  it('marks optimistic message as failed when socket ack returns error and REST fallback rejects', async () => {
    mockSocket.emit.mockImplementation((event, _payload, ack) => {
      if (event === 'message:send' && typeof ack === 'function') {
        ack({ ok: false, error: 'Network fail' });
      }
    });
    vi.spyOn(conversationsApi, 'sendMessage').mockRejectedValue(new Error('REST fail'));

    const wrapper = ({ children }) => <ChatProvider>{children}</ChatProvider>;
    const { result } = renderHook(() => useChat(), { wrapper });

    await act(async () => {
      await result.current.openConversation('c1');
    });

    await act(async () => {
      await expect(result.current.sendTextMessage('c1', 'Will fail')).rejects.toThrow();
    });

    const msgs = result.current.messages;
    expect(msgs).toHaveLength(1);
    expect(msgs[0].status).toBe('failed');
  });

  it('updates document.title with total unread count', async () => {
    const wrapper = ({ children }) => <ChatProvider>{children}</ChatProvider>;
    renderHook(() => useChat(), { wrapper });

    await act(async () => {
      await Promise.resolve();
    });

    expect(document.title).toBe('(3) BRUTALCHAT // Real-Time Messaging');
  });

  it('updates pagination when re-opening a conversation that grew past 30 messages and loads older history', async () => {
    const getSpy = vi
      .spyOn(conversationsApi, 'getMessages')
      .mockResolvedValueOnce({
        messages: [{ _id: 'm2', conversation: 'c1', text: 'Recent', createdAt: '2026-12-08T00:00:00.000Z' }],
        hasMore: false,
        nextCursor: null,
      })
      .mockResolvedValueOnce({
        messages: [{ _id: 'm2', conversation: 'c1', text: 'Recent', createdAt: '2026-12-08T00:00:00.000Z' }],
        hasMore: true,
        nextCursor: '2026-12-08T00:00:00.000Z_m2',
      })
      .mockResolvedValueOnce({
        messages: [{ _id: 'm1', conversation: 'c1', text: 'From 1926', createdAt: '1926-01-01T00:00:00.000Z' }],
        hasMore: false,
        nextCursor: null,
      });

    const wrapper = ({ children }) => <ChatProvider>{children}</ChatProvider>;
    const { result } = renderHook(() => useChat(), { wrapper });

    await act(async () => {
      await result.current.openConversation('c1');
    });
    expect(result.current.pagination.hasMore).toBe(false);

    await act(async () => {
      await result.current.openConversation('c1');
    });
    expect(result.current.pagination.hasMore).toBe(true);

    await act(async () => {
      await result.current.loadOlderMessages('c1');
    });
    expect(getSpy).toHaveBeenCalledTimes(3);
    expect(result.current.messages.map((m) => m.text)).toEqual(['From 1926', 'Recent']);
  });
});
