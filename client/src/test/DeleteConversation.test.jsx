import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, act, within } from '@testing-library/react';
import { ConversationList } from '../components/ConversationList.jsx';
import { ChatWindow } from '../components/ChatWindow.jsx';

const mockDeleteConversation = vi.fn();
const mockOpenConversation = vi.fn();
const mockFetchConversations = vi.fn();

const currentUser = { _id: 'user-1', name: 'Alice', avatarColor: '#DFFF00' };

const directConv = {
  _id: 'conv-direct-1',
  type: 'direct',
  members: [
    currentUser,
    { _id: 'user-2', name: 'Bob', avatarColor: '#C8B7FF' },
  ],
  lastMessage: { text: 'Hey Alice' },
  lastActivityAt: '2026-01-01T10:00:00.000Z',
  unreadCount: 0,
};

const adminGroupConv = {
  _id: 'conv-group-admin',
  type: 'group',
  name: 'Design Squad',
  admin: { _id: 'user-1', name: 'Alice' },
  members: [
    currentUser,
    { _id: 'user-2', name: 'Bob' },
    { _id: 'user-3', name: 'Charlie' },
  ],
  lastMessage: { text: 'Group hello' },
  lastActivityAt: '2026-01-01T11:00:00.000Z',
  unreadCount: 0,
};

const memberGroupConv = {
  _id: 'conv-group-member',
  type: 'group',
  name: 'Other Team',
  admin: { _id: 'user-2', name: 'Bob' },
  members: [
    currentUser,
    { _id: 'user-2', name: 'Bob' },
  ],
  lastMessage: { text: 'Bob is admin' },
  lastActivityAt: '2026-01-01T09:00:00.000Z',
  unreadCount: 0,
};

let chatState = {};

vi.mock('../context/AuthContext.jsx', () => ({
  useAuth: () => ({
    user: currentUser,
    logout: vi.fn(),
  }),
}));

vi.mock('../context/SocketContext.jsx', () => ({
  useSocket: () => ({
    socket: null,
    connectionStatus: 'connected',
    onlineUserIds: new Set(['user-2']),
  }),
}));

vi.mock('../context/ChatContext.jsx', () => ({
  useChat: () => chatState,
}));

describe('Delete Chat & Group UI (Phone Long-Press + Desktop/Tablet Buttons)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mockDeleteConversation.mockReset().mockResolvedValue(undefined);
    mockOpenConversation.mockReset();
    mockFetchConversations.mockReset();

    // jsdom does not implement scrollTo/scrollHeight layout, mock matchMedia safely
    window.matchMedia = vi.fn().mockReturnValue({ matches: false });

    chatState = {
      conversations: [directConv, adminGroupConv, memberGroupConv],
      convsLoading: false,
      convsError: '',
      activeConversationId: 'conv-direct-1',
      activeConversation: directConv,
      messages: [],
      pagination: { hasMore: false, nextCursor: null },
      messagesLoading: false,
      messagesError: '',
      loadingOlder: false,
      typingUsers: [],
      openConversation: mockOpenConversation,
      fetchConversations: mockFetchConversations,
      loadOlderMessages: vi.fn(),
      sendTextMessage: vi.fn(),
      sendImageMessage: vi.fn(),
      addMembersToGroup: vi.fn(),
      deleteConversation: mockDeleteConversation,
    };
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('opens delete options on phone press-and-hold (500ms) and deletes after confirmation', async () => {
    render(<ConversationList onOpenSearch={vi.fn()} onOpenCreateGroup={vi.fn()} />);

    const bobItem = screen.getByText('Bob').closest('button');
    expect(bobItem).toBeTruthy();

    // Simulate touch press and hold for 500ms
    fireEvent.touchStart(bobItem, { touches: [{ clientX: 50, clientY: 50 }] });
    act(() => {
      vi.advanceTimersByTime(500);
    });

    // Should show CHAT OPTIONS modal with DELETE CHAT button
    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeInTheDocument();
    expect(within(dialog).getByText('CHAT OPTIONS')).toBeInTheDocument();
    const deleteOptionBtn = within(dialog).getByRole('button', { name: /delete chat/i });

    // Subsequent click from touchend should NOT open the conversation
    fireEvent.click(bobItem);
    expect(mockOpenConversation).not.toHaveBeenCalled();

    // Tap DELETE CHAT -> confirmation step
    fireEvent.click(deleteOptionBtn);
    expect(screen.getByText('DELETE CHAT?')).toBeInTheDocument();

    // Confirm delete
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /confirm delete/i }));
    });

    expect(mockDeleteConversation).toHaveBeenCalledWith('conv-direct-1');
  });

  it('cancels long-press when finger moves (scrolling) or releases early', () => {
    render(<ConversationList onOpenSearch={vi.fn()} onOpenCreateGroup={vi.fn()} />);
    const bobItem = screen.getByText('Bob').closest('button');

    // Early release before 500ms
    fireEvent.touchStart(bobItem, { touches: [{ clientX: 50, clientY: 50 }] });
    act(() => {
      vi.advanceTimersByTime(250);
    });
    fireEvent.touchEnd(bobItem);
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Scroll movement > 10px cancels long-press
    fireEvent.touchStart(bobItem, { touches: [{ clientX: 50, clientY: 50 }] });
    fireEvent.touchMove(bobItem, { touches: [{ clientX: 50, clientY: 75 }] });
    act(() => {
      vi.advanceTimersByTime(550);
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows admin-only notice for non-admin group long-press and hides sidebar delete button', () => {
    render(<ConversationList onOpenSearch={vi.fn()} onOpenCreateGroup={vi.fn()} />);

    // Non-admin group should NOT have a sidebar delete button
    expect(screen.queryByRole('button', { name: /delete group other team/i })).not.toBeInTheDocument();
    // Admin group SHOULD have a sidebar delete button
    expect(screen.getByRole('button', { name: /delete group design squad/i })).toBeInTheDocument();

    const otherTeamItem = screen.getByText('Other Team').closest('button');
    fireEvent.touchStart(otherTeamItem, { touches: [{ clientX: 20, clientY: 20 }] });
    act(() => {
      vi.advanceTimersByTime(500);
    });

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('GROUP OPTIONS')).toBeInTheDocument();
    expect(within(dialog).getByText(/only the group admin can delete this group/i)).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: /delete group/i })).not.toBeInTheDocument();
  });

  it('deletes a group from sidebar button (desktop/tablet) and from ChatWindow header', async () => {
    const { unmount } = render(<ConversationList onOpenSearch={vi.fn()} onOpenCreateGroup={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /delete group design squad/i }));
    expect(screen.getByText('DELETE GROUP?')).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /confirm delete/i }));
    });
    expect(mockDeleteConversation).toHaveBeenCalledWith('conv-group-admin');
    unmount();

    // Now test ChatWindow header delete button
    mockDeleteConversation.mockClear();
    chatState = {
      ...chatState,
      activeConversationId: 'conv-group-admin',
      activeConversation: adminGroupConv,
    };
    render(<ChatWindow />);

    fireEvent.click(screen.getByRole('button', { name: /delete group/i }));
    expect(screen.getByText('DELETE GROUP?')).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /confirm delete/i }));
    });
    expect(mockDeleteConversation).toHaveBeenCalledWith('conv-group-admin');
  });

  it('keeps modal open and displays error banner if deleteConversation fails', async () => {
    mockDeleteConversation.mockRejectedValueOnce(new Error('Server unavailable'));
    render(<ChatWindow />);

    fireEvent.click(screen.getByRole('button', { name: /delete chat/i }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /confirm delete/i }));
    });

    expect(screen.getByRole('alert')).toHaveTextContent(/server unavailable/i);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('allows opening a chat on the very first tap after cancelling a long-press modal (even when click did not fire on touchend)', () => {
    render(<ConversationList onOpenSearch={vi.fn()} onOpenCreateGroup={vi.fn()} />);

    const bobItem = screen.getByText('Bob').closest('button');
    fireEvent.touchStart(bobItem, { touches: [{ clientX: 40, clientY: 40 }] });
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    // Simulate finger lifting over modal backdrop (touchend without click on bobItem)
    fireEvent.touchEnd(bobItem);

    // Close the modal via Cancel
    fireEvent.click(screen.getByRole('button', { name: /cancel/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Very next tap on Bob should immediately open the conversation
    fireEvent.click(bobItem);
    expect(mockOpenConversation).toHaveBeenCalledTimes(1);
    expect(mockOpenConversation).toHaveBeenCalledWith('conv-direct-1');
  });

  it('auto-closes ConversationList delete modal if the conversation is removed remotely', () => {
    const { rerender } = render(
      <ConversationList onOpenSearch={vi.fn()} onOpenCreateGroup={vi.fn()} />
    );

    const bobItem = screen.getByText('Bob').closest('button');
    fireEvent.touchStart(bobItem, { touches: [{ clientX: 40, clientY: 40 }] });
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    // Remote socket event removes directConv from conversations
    chatState = {
      ...chatState,
      conversations: [adminGroupConv, memberGroupConv],
    };
    rerender(<ConversationList onOpenSearch={vi.fn()} onOpenCreateGroup={vi.fn()} />);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
