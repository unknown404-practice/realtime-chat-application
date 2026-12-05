import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { ChatProvider, useChat } from '../context/ChatContext.jsx';
import { ConversationList } from '../components/ConversationList.jsx';
import { ChatWindow } from '../components/ChatWindow.jsx';
import { conversationsApi } from '../api/chatApi.js';

// Create a lightweight EventEmitter-like mock socket
function createMockSocket() {
  const listeners = new Map();
  return {
    connected: true,
    emit: vi.fn(),
    connect: vi.fn(),
    disconnect: vi.fn(),
    on(event, cb) {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event).add(cb);
    },
    off(event, cb) {
      listeners.get(event)?.delete(cb);
    },
    trigger(event, payload) {
      for (const cb of listeners.get(event) || []) {
        cb(payload);
      }
    },
  };
}

let mockSocket;
let mockConnectionStatus = 'connected';
let mockOnlineUserIds = new Set(['user-2']);

const currentUser = { _id: 'user-1', name: 'Alice', avatarColor: '#DFFF00' };

const directConv = {
  _id: 'conv-1',
  type: 'direct',
  members: [currentUser, { _id: 'user-2', name: 'Bob', avatarColor: '#C8B7FF' }],
  lastMessage: { text: 'Hey Alice' },
  lastActivityAt: '2026-01-01T10:00:00.000Z',
  unreadCount: 0,
};

const directConv2 = {
  _id: 'conv-2',
  type: 'direct',
  members: [currentUser, { _id: 'user-3', name: 'Charlie', avatarColor: '#FF6555' }],
  lastMessage: { text: 'Yo!' },
  lastActivityAt: '2026-01-01T09:00:00.000Z',
  unreadCount: 0,
};

vi.mock('../context/AuthContext.jsx', () => ({
  useAuth: () => ({
    user: currentUser,
    isAuthenticated: true,
    logout: vi.fn(),
  }),
}));

vi.mock('../context/SocketContext.jsx', () => ({
  useSocket: () => ({
    socket: mockSocket,
    connectionStatus: mockConnectionStatus,
    onlineUserIds: mockOnlineUserIds,
  }),
}));

vi.mock('../api/chatApi.js', () => ({
  conversationsApi: {
    list: vi.fn(),
    getMessages: vi.fn(),
    markRead: vi.fn(),
    sendMessage: vi.fn(),
  },
}));

function TestHarness() {
  const { activeConversationId, openConversation } = useChat();
  return (
    <div>
      <button type="button" onClick={() => openConversation('conv-1')}>
        Open Conv 1
      </button>
      <button type="button" onClick={() => openConversation('conv-2')}>
        Open Conv 2
      </button>
      <div data-testid="active-conv">{activeConversationId || 'none'}</div>
      <ConversationList onOpenSearch={vi.fn()} onOpenCreateGroup={vi.fn()} />
      <ChatWindow />
    </div>
  );
}

describe('Presence & Typing Status (Client)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.matchMedia = vi.fn().mockReturnValue({ matches: false });
    mockSocket = createMockSocket();
    mockConnectionStatus = 'connected';
    mockOnlineUserIds = new Set(['user-2']);
    conversationsApi.list.mockResolvedValue({ conversations: [directConv, directConv2] });
    conversationsApi.getMessages.mockResolvedValue({ messages: [], hasMore: false, nextCursor: null });
    conversationsApi.markRead.mockResolvedValue({ unreadCount: 0 });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it('shows ONLINE/OFFLINE badges in both ConversationList and ChatWindow header, and keeps ONLINE visible while typing', async () => {
    render(
      <ChatProvider>
        <TestHarness />
      </ChatProvider>
    );

    await act(async () => {
      await Promise.resolve();
    });

    // ConversationList shows ONLINE for Bob (user-2) and OFFLINE for Charlie (user-3)
    expect(screen.getAllByText('ONLINE').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('OFFLINE').length).toBeGreaterThanOrEqual(1);

    // Open Conv 1 (Bob)
    await act(async () => {
      fireEvent.click(screen.getByText('Open Conv 1'));
      await Promise.resolve();
    });

    // Trigger typing from Bob
    act(() => {
      mockSocket.trigger('typing:update', {
        conversationId: 'conv-1',
        userId: 'user-2',
        name: 'Bob',
        isTyping: true,
      });
    });

    // Both ONLINE badge and Bob is typing... should be visible simultaneously
    expect(screen.getAllByText('ONLINE').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('Bob is typing...').length).toBeGreaterThanOrEqual(1);
    // ConversationList preview also shows typing...
    expect(screen.getByText('typing...')).toBeInTheDocument();
  });

  it('auto-clears stale typing after 6000ms, on message:new, and when user goes offline', async () => {
    render(
      <ChatProvider>
        <TestHarness />
      </ChatProvider>
    );

    await act(async () => {
      fireEvent.click(screen.getByText('Open Conv 1'));
      await Promise.resolve();
    });

    // 1. Stale typing timeout (6000ms)
    act(() => {
      mockSocket.trigger('typing:update', {
        conversationId: 'conv-1',
        userId: 'user-2',
        name: 'Bob',
        isTyping: true,
      });
    });
    expect(screen.getAllByText('Bob is typing...').length).toBeGreaterThanOrEqual(1);

    act(() => {
      vi.advanceTimersByTime(6100);
    });
    expect(screen.queryByText('Bob is typing...')).toBeNull();

    // 2. Cleared immediately on message:new
    act(() => {
      mockSocket.trigger('typing:update', {
        conversationId: 'conv-1',
        userId: 'user-2',
        name: 'Bob',
        isTyping: true,
      });
    });
    expect(screen.getAllByText('Bob is typing...').length).toBeGreaterThanOrEqual(1);

    act(() => {
      mockSocket.trigger('message:new', {
        message: {
          _id: 'msg-1',
          conversation: 'conv-1',
          sender: { _id: 'user-2', name: 'Bob' },
          text: 'Hello!',
          createdAt: new Date().toISOString(),
        },
      });
    });
    expect(screen.queryByText('Bob is typing...')).toBeNull();

    // 3. Cleared immediately when user goes offline
    act(() => {
      mockSocket.trigger('typing:update', {
        conversationId: 'conv-1',
        userId: 'user-2',
        name: 'Bob',
        isTyping: true,
      });
    });
    expect(screen.getAllByText('Bob is typing...').length).toBeGreaterThanOrEqual(1);

    act(() => {
      mockSocket.trigger('presence:update', { userId: 'user-2', isOnline: false });
    });
    expect(screen.queryByText('Bob is typing...')).toBeNull();
  });

  it('emits typing:stop for the previous conversation when switching conversations', async () => {
    render(
      <ChatProvider>
        <TestHarness />
      </ChatProvider>
    );

    await act(async () => {
      fireEvent.click(screen.getByText('Open Conv 1'));
      await Promise.resolve();
    });

    const input = screen.getByLabelText(/message text/i);
    fireEvent.change(input, { target: { value: 'Hi Bob' } });

    expect(mockSocket.emit).toHaveBeenCalledWith('typing:start', { conversationId: 'conv-1' });

    // Switch to Conv 2
    await act(async () => {
      fireEvent.click(screen.getByText('Open Conv 2'));
      await Promise.resolve();
    });

    expect(mockSocket.emit).toHaveBeenCalledWith('typing:stop', { conversationId: 'conv-1' });
  });

  it('clears typing in ConversationList on conversation:updated and shows group online counts (including 0 ONLINE)', async () => {
    const groupConv = {
      _id: 'conv-grp',
      type: 'group',
      name: 'Design Squad',
      admin: currentUser._id,
      members: [
        currentUser,
        { _id: 'user-2', name: 'Bob', avatarColor: '#C8B7FF' },
        { _id: 'user-3', name: 'Charlie', avatarColor: '#FF6555' },
      ],
      lastMessage: { text: 'Welcome' },
      lastActivityAt: '2026-01-01T11:00:00.000Z',
      unreadCount: 0,
    };

    mockOnlineUserIds = new Set();
    conversationsApi.list.mockResolvedValue({ conversations: [groupConv, directConv] });

    render(
      <ChatProvider>
        <TestHarness />
      </ChatProvider>
    );

    await act(async () => {
      await Promise.resolve();
    });

    // Group shows 0 ONLINE in ConversationList when nobody else is online
    expect(screen.getByText('0 ONLINE')).toBeInTheDocument();

    // Charlie starts typing in conv-1 (not open) -> ConversationList shows typing...
    act(() => {
      mockSocket.trigger('typing:update', {
        conversationId: 'conv-1',
        userId: 'user-2',
        name: 'Bob',
        isTyping: true,
      });
    });
    expect(screen.getByText('typing...')).toBeInTheDocument();

    // conversation:updated arrives for conv-1 -> typing clears immediately without needing message:new
    act(() => {
      mockSocket.trigger('conversation:updated', {
        conversationId: 'conv-1',
        lastMessage: { text: 'New msg' },
        lastActivityAt: new Date().toISOString(),
        senderId: 'user-2',
      });
    });
    expect(screen.queryByText('typing...')).toBeNull();
  });
});
