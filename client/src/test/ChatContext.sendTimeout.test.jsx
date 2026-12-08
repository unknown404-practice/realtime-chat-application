import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { ChatProvider, useChat } from '../context/ChatContext.jsx';
import { conversationsApi } from '../api/chatApi.js';

const mockSocket = {
  emit: vi.fn(),
  on: vi.fn(),
  off: vi.fn(),
  once: vi.fn(),
};

vi.mock('../context/AuthContext.jsx', () => ({
  useAuth: () => ({ user: { _id: 'u1', name: 'Alice' }, isAuthenticated: true }),
}));

vi.mock('../context/SocketContext.jsx', () => ({
  useSocket: () => ({ socket: mockSocket, connectionStatus: 'connected' }),
}));

describe('CRIT-02: sendTextMessage socket ack timeout & REST fallback', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    vi.spyOn(conversationsApi, 'list').mockResolvedValue({ conversations: [] });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('falls back to REST when socket ack never arrives instead of hanging forever', async () => {
    mockSocket.emit.mockImplementation(() => {
      // Simulate dropped ack
    });
    const restSpy = vi.spyOn(conversationsApi, 'sendMessage').mockResolvedValue({
      message: {
        _id: 'm-rest-1',
        conversation: 'c1',
        sender: { _id: 'u1', name: 'Alice' },
        text: 'Hello fallback',
        createdAt: new Date().toISOString(),
      },
    });

    const wrapper = ({ children }) => <ChatProvider>{children}</ChatProvider>;
    const { result } = renderHook(() => useChat(), { wrapper });

    let sendPromise;
    await act(async () => {
      sendPromise = result.current.sendTextMessage('c1', 'Hello fallback');
      await vi.advanceTimersByTimeAsync(8100);
    });

    const msg = await sendPromise;
    expect(restSpy).toHaveBeenCalledWith(
      'c1',
      'Hello fallback',
      expect.objectContaining({ clientTempId: expect.any(String), replyTo: null })
    );
    expect(msg._id).toBe('m-rest-1');
  });
});
