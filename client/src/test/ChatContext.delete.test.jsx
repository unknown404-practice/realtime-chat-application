import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, act, waitFor } from '@testing-library/react';
import { ChatProvider, useChat } from '../context/ChatContext.jsx';
import { conversationsApi } from '../api/chatApi.js';

const socketHandlers = new Map();
const mockSocket = {
  on: vi.fn((event, cb) => {
    socketHandlers.set(event, cb);
  }),
  off: vi.fn((event) => {
    socketHandlers.delete(event);
  }),
  emit: vi.fn(),
};

vi.mock('../context/AuthContext.jsx', () => ({
  useAuth: () => ({
    user: { _id: 'user-1', name: 'Alice' },
    isAuthenticated: true,
  }),
}));

vi.mock('../context/SocketContext.jsx', () => ({
  useSocket: () => ({
    socket: mockSocket,
    connectionStatus: 'connected',
  }),
}));

vi.mock('../api/chatApi.js', () => ({
  conversationsApi: {
    list: vi.fn(),
    getMessages: vi.fn(),
    markRead: vi.fn(),
    deleteConversation: vi.fn(),
  },
}));

function TestHarness() {
  const {
    conversations,
    activeConversationId,
    messages,
    openConversation,
    deleteConversation,
  } = useChat();

  return (
    <div>
      <div data-testid="conv-count">{conversations.length}</div>
      <div data-testid="active-id">{activeConversationId || 'none'}</div>
      <div data-testid="msg-count">{messages.length}</div>
      <button type="button" onClick={() => openConversation('conv-1')}>
        Open
      </button>
      <button type="button" onClick={() => deleteConversation('conv-1')}>
        Delete
      </button>
    </div>
  );
}

describe('ChatContext conversation deletion & Socket.io sync', () => {
  beforeEach(() => {
    socketHandlers.clear();
    mockSocket.on.mockClear();
    mockSocket.off.mockClear();
    mockSocket.emit.mockClear();

    conversationsApi.list.mockResolvedValue({
      conversations: [
        { _id: 'conv-1', type: 'direct', members: [{ _id: 'user-1' }, { _id: 'user-2' }] },
        { _id: 'conv-2', type: 'group', name: 'Room', members: [{ _id: 'user-1' }] },
      ],
    });
    conversationsApi.getMessages.mockResolvedValue({
      messages: [{ _id: 'msg-1', conversation: 'conv-1', text: 'hi', createdAt: '2026-01-01T00:00:00Z' }],
      hasMore: false,
      nextCursor: null,
    });
    conversationsApi.markRead.mockResolvedValue({ ok: true });
    conversationsApi.deleteConversation.mockResolvedValue({ deleted: true, conversationId: 'conv-1' });
  });

  it('removes conversation, messages, and activeConversationId on conversation:deleted socket event', async () => {
    render(
      <ChatProvider>
        <TestHarness />
      </ChatProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('conv-count')).toHaveTextContent('2');
    });

    await act(async () => {
      screen.getByText('Open').click();
    });

    await waitFor(() => {
      expect(screen.getByTestId('active-id')).toHaveTextContent('conv-1');
      expect(screen.getByTestId('msg-count')).toHaveTextContent('1');
    });

    act(() => {
      const handler = socketHandlers.get('conversation:deleted');
      expect(handler).toBeTypeOf('function');
      handler({ conversationId: 'conv-1', deletedBy: 'user-2' });
    });

    expect(screen.getByTestId('conv-count')).toHaveTextContent('1');
    expect(screen.getByTestId('active-id')).toHaveTextContent('none');
    expect(screen.getByTestId('msg-count')).toHaveTextContent('0');
  });

  it('treats 404 from deleteConversation API as idempotent local cleanup', async () => {
    conversationsApi.deleteConversation.mockRejectedValueOnce({ response: { status: 404 } });

    render(
      <ChatProvider>
        <TestHarness />
      </ChatProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('conv-count')).toHaveTextContent('2');
    });

    await act(async () => {
      screen.getByText('Open').click();
    });

    await waitFor(() => {
      expect(screen.getByTestId('active-id')).toHaveTextContent('conv-1');
    });

    await act(async () => {
      screen.getByText('Delete').click();
    });

    expect(screen.getByTestId('conv-count')).toHaveTextContent('1');
    expect(screen.getByTestId('active-id')).toHaveTextContent('none');
  });
});
