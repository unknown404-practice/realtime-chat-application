import { useEffect, useRef, useState } from 'react';
import { LogOut, MessageSquarePlus, Users, RefreshCw, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useSocket } from '../context/SocketContext.jsx';
import { useChat } from '../context/ChatContext.jsx';
import { Avatar } from './Avatar.jsx';
import { DeleteConversationModal } from './DeleteConversationModal.jsx';
import './ConversationList.css';

const LONG_PRESS_MS = 500;
const MOVE_TOLERANCE_PX = 10;

export function canDeleteConversation(conv, currentUserId) {
  if (!conv || !currentUserId) return false;
  if (conv.type !== 'group') return true;
  return String(conv.admin?._id || conv.admin) === String(currentUserId);
}

function formatShortTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function getConversationDisplay(conv, currentUserId, onlineUserIds) {
  if (conv.type === 'group') {
    const otherMembers = (conv.members || []).filter(
      (m) => String(m?._id || m) !== String(currentUserId)
    );
    const onlineCount = otherMembers.filter((m) =>
      onlineUserIds.has(String(m?._id || m))
    ).length;
    return {
      title: conv.name || 'Group Chat',
      isGroup: true,
      isOnline: null,
      onlineCount,
      avatarColor: '#C8B7FF',
    };
  }
  const other = (conv.members || []).find((m) => String(m?._id || m) !== String(currentUserId));
  return {
    title: other?.name || 'Direct Chat',
    isGroup: false,
    isOnline: other ? onlineUserIds.has(String(other?._id || other)) : false,
    onlineCount: 0,
    avatarColor: other?.avatarColor || '#DFFF00',
  };
}

export function ConversationList({ onOpenSearch, onOpenCreateGroup }) {
  const { user, logout } = useAuth();
  const { connectionStatus, onlineUserIds } = useSocket();
  const {
    conversations,
    convsLoading,
    convsError,
    activeConversationId,
    typingByConv = {},
    openConversation,
    fetchConversations,
    deleteConversation,
  } = useChat();

  const [pressingId, setPressingId] = useState(null);
  const [deleteModalState, setDeleteModalState] = useState(null);
  const pressTimerRef = useRef(null);
  const pressOriginRef = useRef(null);
  const longPressTriggeredRef = useRef(null);
  const longPressResetTimerRef = useRef(null);

  const clearLongPressResetTimer = () => {
    if (longPressResetTimerRef.current) {
      clearTimeout(longPressResetTimerRef.current);
      longPressResetTimerRef.current = null;
    }
  };

  const scheduleLongPressReset = () => {
    if (!longPressTriggeredRef.current) return;
    clearLongPressResetTimer();
    longPressResetTimerRef.current = setTimeout(() => {
      longPressTriggeredRef.current = null;
      longPressResetTimerRef.current = null;
    }, 400);
  };

  const clearPressTimer = () => {
    if (pressTimerRef.current) {
      clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
    pressOriginRef.current = null;
    setPressingId(null);
    scheduleLongPressReset();
  };

  useEffect(() => () => {
    if (pressTimerRef.current) clearTimeout(pressTimerRef.current);
    clearLongPressResetTimer();
  }, []);

  useEffect(() => {
    if (!deleteModalState?.conversation?._id) return;
    const stillExists = conversations.some(
      (c) => String(c._id) === String(deleteModalState.conversation._id)
    );
    if (!stillExists) {
      setDeleteModalState(null);
      longPressTriggeredRef.current = null;
    }
  }, [conversations, deleteModalState]);

  const startLongPress = (conv, meta, clientX, clientY) => {
    clearPressTimer();
    clearLongPressResetTimer();
    longPressTriggeredRef.current = null;
    pressOriginRef.current = { x: clientX, y: clientY };
    setPressingId(conv._id);

    pressTimerRef.current = setTimeout(() => {
      pressTimerRef.current = null;
      pressOriginRef.current = null;
      longPressTriggeredRef.current = conv._id;
      setPressingId(null);
      setDeleteModalState({
        conversation: conv,
        title: meta.title,
        canDelete: canDeleteConversation(conv, user?._id),
        initialMode: 'options',
      });
    }, LONG_PRESS_MS);
  };

  const checkMoveCancel = (clientX, clientY) => {
    if (!pressOriginRef.current) return;
    if (
      Math.abs(clientX - pressOriginRef.current.x) > MOVE_TOLERANCE_PX ||
      Math.abs(clientY - pressOriginRef.current.y) > MOVE_TOLERANCE_PX
    ) {
      clearPressTimer();
    }
  };

  const statusLabel =
    connectionStatus === 'connected'
      ? 'LIVE'
      : connectionStatus === 'connecting'
        ? 'CONNECTING'
        : 'RECONNECTING';

  return (
    <aside className="conv-sidebar" aria-label="Conversations">
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          padding: '8px 14px',
          background: 'var(--ink)',
          color: 'var(--acid)',
          fontFamily: 'var(--font-display)',
          fontWeight: 700,
          fontSize: '0.95rem',
          letterSpacing: '0.03em',
        }}
      >
        <img
          src="/logo.jpg"
          alt="BRUTALCHAT"
          style={{ width: 26, height: 26, border: '1.5px solid var(--acid)', objectFit: 'cover' }}
        />
        <span>BRUTALCHAT</span>
      </div>
      <div className="conv-topbar">
        <div className="conv-user-block">
          <Avatar name={user?.name} color={user?.avatarColor} isOnline={connectionStatus === 'connected'} size={38} />
          <div style={{ minWidth: 0 }}>
            <div className="conv-user-name">{user?.name}</div>
            <span
              className={`conv-status-pill ${
                connectionStatus !== 'connected' ? 'conv-status-pill--offline' : ''
              }`}
            >
              {statusLabel}
            </span>
          </div>
        </div>

        <button
          type="button"
          className="nb-btn"
          style={{ minHeight: 38, padding: '6px 10px' }}
          onClick={logout}
          aria-label="Log out"
          title="Log out"
        >
          <LogOut size={16} />
        </button>
      </div>

      <div className="conv-actions">
        <button type="button" className="nb-btn nb-btn--acid" onClick={onOpenSearch}>
          <MessageSquarePlus size={16} /> NEW CHAT
        </button>
        <button type="button" className="nb-btn nb-btn--cobalt" onClick={onOpenCreateGroup}>
          <Users size={16} /> NEW GROUP
        </button>
      </div>

      <div className="conv-list-scroll">
        {convsError && (
          <div className="nb-error-banner" role="alert">
            <div>{convsError}</div>
            <button
              type="button"
              className="nb-btn"
              style={{ marginTop: 8, minHeight: 36 }}
              onClick={fetchConversations}
            >
              <RefreshCw size={14} /> RETRY
            </button>
          </div>
        )}

        {convsLoading && conversations.length === 0 ? (
          <div className="conv-empty-state">
            <p style={{ margin: 0, fontFamily: 'var(--font-mono)', fontWeight: 700 }}>
              LOADING CHATS...
            </p>
          </div>
        ) : conversations.length === 0 ? (
          <div className="conv-empty-state">
            <p style={{ margin: '0 0 10px', fontWeight: 700 }}>No conversations yet</p>
            <p style={{ margin: 0, color: 'var(--muted)', fontSize: '0.875rem' }}>
              Tap NEW CHAT to message someone or NEW GROUP to start a room.
            </p>
          </div>
        ) : (
          conversations.map((conv) => {
            const meta = getConversationDisplay(conv, user?._id, onlineUserIds);
            const active = conv._id === activeConversationId;
            const canDelete = canDeleteConversation(conv, user?._id);
            const typingNames = Object.values(typingByConv[String(conv._id)] || {});
            const typingLabel =
              typingNames.length === 1
                ? meta.isGroup
                  ? `${typingNames[0]} is typing...`
                  : 'typing...'
                : typingNames.length > 1
                  ? `${typingNames.length} typing...`
                  : '';
            const preview = conv.lastMessage?.image
              ? conv.lastMessage.text
                ? `[IMAGE] ${conv.lastMessage.text}`
                : '[IMAGE]'
              : conv.lastMessage?.text || 'No messages yet';

            return (
              <div
                key={conv._id}
                className={`conv-item-wrap ${active ? 'conv-item-wrap--active' : ''}`}
              >
                <button
                  type="button"
                  className={`conv-item ${active ? 'conv-item--active' : ''} ${
                    pressingId === conv._id ? 'conv-item--pressing' : ''
                  }`}
                  onPointerDown={(e) => {
                    if (e.pointerType === 'touch' || e.pointerType === 'pen') {
                      startLongPress(conv, meta, e.clientX, e.clientY);
                    }
                  }}
                  onPointerMove={(e) => checkMoveCancel(e.clientX, e.clientY)}
                  onPointerUp={clearPressTimer}
                  onPointerCancel={clearPressTimer}
                  onTouchStart={(e) => {
                    if (!pressTimerRef.current && e.touches?.[0]) {
                      startLongPress(conv, meta, e.touches[0].clientX, e.touches[0].clientY);
                    }
                  }}
                  onTouchMove={(e) => {
                    if (e.touches?.[0]) {
                      checkMoveCancel(e.touches[0].clientX, e.touches[0].clientY);
                    }
                  }}
                  onTouchEnd={clearPressTimer}
                  onTouchCancel={clearPressTimer}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    clearPressTimer();
                    setDeleteModalState({
                      conversation: conv,
                      title: meta.title,
                      canDelete,
                      initialMode: 'options',
                    });
                  }}
                  onClick={() => {
                    if (longPressTriggeredRef.current === conv._id) {
                      longPressTriggeredRef.current = null;
                      return;
                    }
                    openConversation(conv._id);
                  }}
                  aria-current={active ? 'true' : undefined}
                >
                  <Avatar
                    name={meta.title}
                    color={meta.avatarColor}
                    isGroup={meta.isGroup}
                    isOnline={meta.isOnline}
                    size={42}
                  />
                  <div className="conv-item__body">
                    <div className="conv-item__row">
                      <div className="conv-item__title-wrap">
                        <span className="conv-item__title">{meta.title}</span>
                        <span
                          className={`conv-presence-pill ${
                            meta.isGroup
                              ? meta.onlineCount > 0
                                ? 'conv-presence-pill--online'
                                : 'conv-presence-pill--offline'
                              : meta.isOnline
                                ? 'conv-presence-pill--online'
                                : 'conv-presence-pill--offline'
                          }`}
                        >
                          {meta.isGroup
                            ? `${meta.onlineCount} ONLINE`
                            : meta.isOnline
                              ? 'ONLINE'
                              : 'OFFLINE'}
                        </span>
                      </div>
                      <span className="conv-item__time">
                        {formatShortTime(conv.lastActivityAt || conv.updatedAt)}
                      </span>
                    </div>
                    <div className="conv-item__row">
                      <span
                        className={`conv-item__preview ${
                          typingLabel ? 'conv-item__preview--typing' : ''
                        }`}
                      >
                        {typingLabel || preview}
                      </span>
                      {conv.unreadCount > 0 && (
                        <span className="conv-unread-badge" aria-label={`${conv.unreadCount} unread`}>
                          {conv.unreadCount}
                        </span>
                      )}
                    </div>
                  </div>
                </button>

                {canDelete && (
                  <button
                    type="button"
                    className="conv-item__delete"
                    onClick={(e) => {
                      e.stopPropagation();
                      setDeleteModalState({
                        conversation: conv,
                        title: meta.title,
                        canDelete: true,
                        initialMode: 'confirm',
                      });
                    }}
                    aria-label={meta.isGroup ? `Delete group ${meta.title}` : `Delete chat with ${meta.title}`}
                    title={meta.isGroup ? 'Delete group' : 'Delete chat'}
                  >
                    <Trash2 size={15} />
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>

      {deleteModalState && (
        <DeleteConversationModal
          conversation={deleteModalState.conversation}
          title={deleteModalState.title}
          canDelete={deleteModalState.canDelete}
          initialMode={deleteModalState.initialMode}
          onClose={() => {
            longPressTriggeredRef.current = null;
            clearLongPressResetTimer();
            setDeleteModalState(null);
          }}
          onConfirmDelete={deleteConversation}
        />
      )}
    </aside>
  );
}
