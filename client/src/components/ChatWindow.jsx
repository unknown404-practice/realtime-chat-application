import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CornerUpLeft,
  ImagePlus,
  LogOut,
  Pencil,
  Send,
  Users,
  X,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useSocket } from '../context/SocketContext.jsx';
import { useChat } from '../context/ChatContext.jsx';
import { Avatar } from './Avatar.jsx';
import { canDeleteConversation, getConversationDisplay } from './ConversationList.jsx';
import { GroupInfoModal } from './GroupModal.jsx';
import { DeleteConversationModal } from './DeleteConversationModal.jsx';
import './ChatWindow.css';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp']);

function formatTimestamp(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function ChatWindow() {
  const { user } = useAuth();
  const { socket, connectionStatus, onlineUserIds } = useSocket();
  const {
    activeConversation,
    activeConversationId,
    messages,
    pagination,
    messagesLoading,
    messagesError,
    loadingOlder,
    typingUsers,
    openConversation,
    loadOlderMessages,
    sendTextMessage,
    sendImageMessage,
    editMessage,
    deleteMessage,
    addMembersToGroup,
    renameGroup,
    removeGroupMember,
    deleteConversation,
  } = useChat();

  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [showGroupInfo, setShowGroupInfo] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [brokenImages, setBrokenImages] = useState(() => new Set());
  const [lightboxImage, setLightboxImage] = useState(null);
  const [hasUnreadBelow, setHasUnreadBelow] = useState(false);
  const [replyTarget, setReplyTarget] = useState(null);
  const [editingMsg, setEditingMsg] = useState(null);

  const listRef = useRef(null);
  const fileInputRef = useRef(null);
  const textareaRef = useRef(null);
  const isNearBottomRef = useRef(true);
  const lastConvIdRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const isTypingRef = useRef(false);
  const lastTypingEmitRef = useRef(0);
  const prevScrollHeightRef = useRef(0);
  const prependingRef = useRef(false);
  const draftsByConvRef = useRef(new Map());
  const textRef = useRef('');

  // Clean up object URL for image preview
  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl('');
      return;
    }
    const url = URL.createObjectURL(selectedFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedFile]);

  // Reset composer state on conversation switch, preserve per-conversation drafts, and stop typing
  useEffect(() => {
    setSendError('');
    setSelectedFile(null);
    setUploadProgress(0);
    setShowGroupInfo(false);
    setShowDeleteConfirm(false);
    setLightboxImage(null);
    setReplyTarget(null);
    setEditingMsg(null);
    setBrokenImages(new Set());
    setHasUnreadBelow(false);
    isNearBottomRef.current = true;
    const restoredDraft = activeConversationId
      ? draftsByConvRef.current.get(activeConversationId) || ''
      : '';
    setText(restoredDraft);
    textRef.current = restoredDraft;
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
    isTypingRef.current = false;
    lastTypingEmitRef.current = 0;
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);

    const leavingConvId = activeConversationId;
    const draftsMap = draftsByConvRef.current;
    return () => {
      if (leavingConvId) {
        draftsMap.set(leavingConvId, textRef.current);
      }
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = null;
      }
      if (isTypingRef.current && socket && socket.connected !== false && leavingConvId) {
        socket.emit('typing:stop', { conversationId: leavingConvId });
      }
      isTypingRef.current = false;
      lastTypingEmitRef.current = 0;
    };
  }, [socket, activeConversationId]);

  useEffect(() => {
    if (!lightboxImage) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setLightboxImage(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxImage]);

  // Scroll to bottom on new message only when near bottom (or self/initial switch), and preserve scroll when prepending
  useLayoutEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const switchedConv = lastConvIdRef.current !== activeConversationId;
    lastConvIdRef.current = activeConversationId;

    if (prependingRef.current) {
      const diff = el.scrollHeight - prevScrollHeightRef.current;
      el.scrollTop = diff;
      prependingRef.current = false;
      return;
    }

    const lastMsg = messages[messages.length - 1];
    const isOwnLast = lastMsg && String(lastMsg.sender?._id || lastMsg.sender) === String(user?._id);
    if (switchedConv || isNearBottomRef.current || isOwnLast) {
      el.scrollTop = el.scrollHeight;
      setHasUnreadBelow(false);
    } else if (messages.length > 0) {
      setHasUnreadBelow(true);
    }
  }, [messages, activeConversationId, user?._id]);

  const handleLoadOlder = async () => {
    if (!activeConversationId || loadingOlder || !pagination.hasMore) return;
    const el = listRef.current;
    if (el) {
      prevScrollHeightRef.current = el.scrollHeight;
      prependingRef.current = true;
    }
    try {
      const loaded = await loadOlderMessages(activeConversationId);
      if (!loaded) {
        prependingRef.current = false;
      }
    } catch {
      prependingRef.current = false;
    }
  };

  const handleScroll = () => {
    const el = listRef.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
    isNearBottomRef.current = nearBottom;
    if (nearBottom) {
      setHasUnreadBelow(false);
    }
    if (el.scrollTop <= 40 && pagination.hasMore && !loadingOlder) {
      handleLoadOlder();
    }
  };

  const stopTyping = () => {
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }
    if (isTypingRef.current && socket && socket.connected !== false && activeConversationId) {
      socket.emit('typing:stop', { conversationId: activeConversationId });
    }
    isTypingRef.current = false;
    lastTypingEmitRef.current = 0;
  };

  const handleTextChange = (e) => {
    const val = e.target.value;
    setText(val);
    textRef.current = val;
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 120)}px`;
    }

    if (!socket || connectionStatus !== 'connected' || !activeConversationId) return;
    if (val.trim().length > 0) {
      const now = Date.now();
      if (!isTypingRef.current || now - lastTypingEmitRef.current >= 2500) {
        socket.emit('typing:start', { conversationId: activeConversationId });
        isTypingRef.current = true;
        lastTypingEmitRef.current = now;
      }
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = setTimeout(() => {
        stopTyping();
      }, 2200);
    } else {
      stopTyping();
    }
  };

  const handleFileChange = (e) => {
    setSendError('');
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      setSendError('Unsupported format. Choose PNG, JPEG, GIF, or WebP.');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setSendError('Image must be 5 MB or smaller.');
      return;
    }
    setSelectedFile(file);
  };

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    if (sending || !activeConversationId) return;
    const trimmed = text.trim();
    if (!trimmed && !selectedFile) return;

    setSending(true);
    setSendError('');
    setUploadProgress(0);
    stopTyping();

    try {
      if (editingMsg) {
        await editMessage(activeConversationId, editingMsg._id, trimmed);
        setEditingMsg(null);
        setText('');
        textRef.current = '';
        draftsByConvRef.current.delete(activeConversationId);
      } else if (selectedFile) {
        await sendImageMessage(activeConversationId, selectedFile, trimmed, (ev) => {
          if (ev.total) setUploadProgress(Math.round((ev.loaded / ev.total) * 100));
        });
        setSelectedFile(null);
        setReplyTarget(null);
        setText('');
        textRef.current = '';
        draftsByConvRef.current.delete(activeConversationId);
      } else {
        await sendTextMessage(activeConversationId, trimmed, { replyTo: replyTarget });
        setReplyTarget(null);
        setText('');
        textRef.current = '';
        draftsByConvRef.current.delete(activeConversationId);
      }
    } catch (err) {
      setSendError(err?.message || 'Failed to send message');
    } finally {
      setSending(false);
      setUploadProgress(0);
    }
  };

  const handleKeyDown = (e) => {
    if (e.nativeEvent?.isComposing) return;
    const isTouch = window.matchMedia('(pointer: coarse)').matches;
    if (!isTouch && e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  if (!activeConversation) {
    return (
      <section className="chat-empty-pane" aria-label="No conversation selected">
        <div className="chat-empty-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
            <img
              src="/logo.jpg"
              alt="BRUTALCHAT logo"
              style={{
                width: 52,
                height: 52,
                border: '2px solid var(--ink)',
                boxShadow: 'var(--shadow-small)',
                objectFit: 'cover',
              }}
            />
            <span className="nb-badge">READY</span>
          </div>
          <h2 style={{ fontFamily: 'var(--font-display)', margin: '0 0 8px' }}>
            SELECT A CONVERSATION
          </h2>
          <p style={{ margin: 0, color: 'var(--muted)', lineHeight: 1.5 }}>
            Pick an existing chat from the sidebar or start a new direct or group conversation.
          </p>
        </div>
      </section>
    );
  }

  const meta = getConversationDisplay(activeConversation, user?._id, onlineUserIds);
  const canDelete = canDeleteConversation(activeConversation, user?._id);
  const isAdmin =
    meta.isGroup &&
    String(activeConversation.admin?._id || activeConversation.admin) === String(user?._id);
  const typingText =
    typingUsers.length === 1
      ? `${typingUsers[0]} is typing...`
      : typingUsers.length > 1
        ? `${typingUsers.join(', ')} are typing...`
        : '';

  return (
    <section className="chat-window" aria-label={`Conversation with ${meta.title}`}>
      <header className="chat-header">
        <div className="chat-header__left">
          <button
            type="button"
            className="nb-btn chat-header__back"
            style={{ minHeight: 40, padding: '6px 10px' }}
            onClick={() => openConversation(null)}
            aria-label="Back to conversations"
          >
            <ArrowLeft size={18} />
          </button>
          <Avatar
            name={meta.title}
            color={meta.avatarColor}
            isGroup={meta.isGroup}
            isOnline={meta.isOnline}
            size={40}
          />
          <div style={{ minWidth: 0 }}>
            <h2 className="chat-header__title">{meta.title}</h2>
            <div className="chat-header__sub">
              {meta.isGroup ? (
                <>
                  <span className="chat-status-pill chat-status-pill--neutral">
                    {activeConversation.members?.length || 0} MEMBERS
                  </span>
                  <span
                    className={`chat-status-pill ${
                      meta.onlineCount > 0 ? 'chat-status-pill--online' : 'chat-status-pill--offline'
                    }`}
                  >
                    {meta.onlineCount} ONLINE
                  </span>
                </>
              ) : (
                <span
                  className={`chat-status-pill ${
                    meta.isOnline ? 'chat-status-pill--online' : 'chat-status-pill--offline'
                  }`}
                >
                  {meta.isOnline ? 'ONLINE' : 'OFFLINE'}
                </span>
              )}
              {typingText && (
                <span className="chat-status-pill chat-status-pill--typing">
                  {typingText}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="chat-header__actions">
          {meta.isGroup && (
            <button
              type="button"
              className="nb-btn"
              style={{ minHeight: 40, padding: '6px 12px' }}
              onClick={() => setShowGroupInfo(true)}
              aria-label="Group info and members"
              title="Group info and members"
            >
              <Users size={16} /> <span className="sr-only">Group Info</span>
            </button>
          )}
          {meta.isGroup && user?._id && (
            <button
              type="button"
              className="nb-btn nb-btn--amber"
              style={{ minHeight: 40, padding: '6px 10px' }}
              onClick={() => removeGroupMember(activeConversationId, user._id).catch((err) => setSendError(err?.response?.data?.error || 'Failed to leave group'))}
              aria-label="Leave group"
              title="Leave group"
            >
              <LogOut size={16} />
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              className="nb-btn nb-btn--coral"
              style={{ minHeight: 40, padding: '6px 10px' }}
              onClick={() => setShowDeleteConfirm(true)}
              aria-label={meta.isGroup ? 'Delete group' : 'Delete chat'}
              title={meta.isGroup ? 'Delete group' : 'Delete chat'}
            >
              <Trash2 size={16} />
            </button>
          )}
        </div>
      </header>

      <div className="chat-messages" ref={listRef} onScroll={handleScroll}>
        {pagination.hasMore && (
          <button
            type="button"
            className="nb-btn chat-load-older"
            onClick={handleLoadOlder}
            disabled={loadingOlder}
          >
            {loadingOlder ? 'LOADING OLDER...' : 'LOAD OLDER MESSAGES'}
          </button>
        )}

        {messagesError && (
          <div className="nb-error-banner" role="alert">
            {messagesError}{' '}
            <button
              type="button"
              className="nb-btn"
              style={{ marginLeft: 8, minHeight: 32 }}
              onClick={() => openConversation(activeConversationId)}
            >
              <RefreshCw size={14} /> RETRY
            </button>
          </div>
        )}

        {messagesLoading && messages.length === 0 ? (
          <p style={{ fontFamily: 'var(--font-mono)', textAlign: 'center' }}>LOADING HISTORY...</p>
        ) : messages.length === 0 ? (
          <p style={{ color: 'var(--muted)', textAlign: 'center', marginTop: 32 }}>
            No messages yet. Say hello!
          </p>
        ) : (
          messages.map((msg) => {
            const senderId = String(msg.sender?._id || msg.sender);
            const isOwn = senderId === String(user?._id);
            const senderName = msg.sender?.name || 'User';
            const isDeleted = Boolean(msg.deletedAt);
            const isTemp = String(msg._id).startsWith('temp_');

            return (
              <div key={msg._id} className={`msg-row ${isOwn ? 'msg-row--own' : 'msg-row--other'}`}>
                {!isOwn && meta.isGroup && <span className="msg-sender">{senderName}</span>}
                <div className={`msg-bubble ${isOwn ? 'msg-bubble--own' : ''}`}>
                  {msg.replyTo && (
                    <div className="msg-reply-quote">
                      <strong>{msg.replyTo.sender?.name || 'User'}:</strong>{' '}
                      {msg.replyTo.deletedAt
                        ? 'Message deleted'
                        : msg.replyTo.text || (msg.replyTo.image ? '[Image]' : '')}
                    </div>
                  )}
                  {isDeleted ? (
                    <p className="msg-deleted">Message deleted</p>
                  ) : (
                    <>
                      {msg.image?.url &&
                        (brokenImages.has(msg._id) ? (
                          <button
                            type="button"
                            className="nb-badge"
                            style={{ marginBottom: 6, background: 'var(--surface-alt)', cursor: 'pointer' }}
                            onClick={() =>
                              setBrokenImages((prev) => {
                                const next = new Set(prev);
                                next.delete(msg._id);
                                return next;
                              })
                            }
                          >
                            IMAGE UNAVAILABLE (RETRY)
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="msg-image-btn"
                            onClick={() =>
                              setLightboxImage({
                                url: msg.image.url,
                                alt: msg.text ? `Attachment: ${msg.text}` : 'Shared image',
                                caption: msg.text || '',
                                senderName: isOwn ? 'You' : senderName,
                                time: formatTimestamp(msg.createdAt),
                              })
                            }
                            aria-label="View full size image"
                          >
                            <img
                              className="msg-image"
                              src={msg.image.url}
                              alt={msg.text ? `Attachment: ${msg.text}` : 'Shared image'}
                              loading="lazy"
                              onLoad={() => {
                                if (isNearBottomRef.current && listRef.current) {
                                  listRef.current.scrollTop = listRef.current.scrollHeight;
                                }
                              }}
                              onError={() =>
                                setBrokenImages((prev) => new Set(prev).add(msg._id))
                              }
                            />
                          </button>
                        ))}
                      {msg.text && <p className="msg-text">{msg.text}</p>}
                    </>
                  )}
                </div>
                <div className="msg-footer">
                  <span className="msg-time">
                    {msg.status === 'sending'
                      ? 'SENDING...'
                      : msg.status === 'failed'
                        ? 'FAILED'
                        : `${formatTimestamp(msg.createdAt)}${msg.editedAt ? ' (edited)' : ''}`}
                  </span>
                  {msg.status === 'failed' && (
                    <button
                      type="button"
                      className="msg-action-btn"
                      onClick={() =>
                        sendTextMessage(activeConversationId, msg.text, {
                          existingTempId: msg._id,
                          replyTo: msg.replyTo,
                        }).catch(() => {})
                      }
                    >
                      RETRY
                    </button>
                  )}
                  {!isTemp && !isDeleted && (
                    <span className="msg-actions">
                      <button
                        type="button"
                        className="msg-action-btn"
                        onClick={() => {
                          setEditingMsg(null);
                          setReplyTarget(msg);
                          textareaRef.current?.focus();
                        }}
                        aria-label="Reply to message"
                        title="Reply"
                      >
                        <CornerUpLeft size={11} />
                      </button>
                      {isOwn && msg.text && !msg.image?.url && (
                        <button
                          type="button"
                          className="msg-action-btn"
                          onClick={() => {
                            setReplyTarget(null);
                            setEditingMsg(msg);
                            setText(msg.text);
                            textRef.current = msg.text;
                            textareaRef.current?.focus();
                          }}
                          aria-label="Edit message"
                          title="Edit"
                        >
                          <Pencil size={11} />
                        </button>
                      )}
                      {(isOwn || isAdmin) && (
                        <button
                          type="button"
                          className="msg-action-btn"
                          onClick={() => deleteMessage(activeConversationId, msg._id).catch(() => {})}
                          aria-label="Delete message"
                          title="Delete message"
                        >
                          <Trash2 size={11} />
                        </button>
                      )}
                    </span>
                  )}
                </div>
              </div>
            );
          })
        )}
        {hasUnreadBelow && (
          <button
            type="button"
            className="nb-btn nb-btn--acid chat-jump-bottom"
            onClick={() => {
              if (listRef.current) {
                listRef.current.scrollTop = listRef.current.scrollHeight;
              }
              setHasUnreadBelow(false);
            }}
          >
            NEW MESSAGES ↓
          </button>
        )}
      </div>

      <div
        className={`chat-typing-bar ${typingText ? 'chat-typing-bar--active' : ''}`}
        aria-live="polite"
      >
        {typingText}
      </div>

      <form className="chat-composer-wrap" onSubmit={handleSubmit}>
        {sendError && (
          <div className="nb-error-banner" role="alert">
            {sendError}
          </div>
        )}

        {(replyTarget || editingMsg) && (
          <div className="chat-reply-bar">
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {editingMsg
                ? `EDITING: ${editingMsg.text}`
                : `REPLYING TO ${replyTarget.sender?.name || 'User'}: ${
                    replyTarget.text || '[Image]'
                  }`}
            </span>
            <button
              type="button"
              className="nb-btn"
              style={{ minHeight: 28, padding: '2px 8px' }}
              onClick={() => {
                if (editingMsg) {
                  setEditingMsg(null);
                  setText('');
                  textRef.current = '';
                }
                setReplyTarget(null);
              }}
              aria-label="Cancel reply or edit"
            >
              <X size={14} />
            </button>
          </div>
        )}

        {selectedFile && (
          <div className="chat-image-preview">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
              {previewUrl && <img src={previewUrl} alt="Selected upload preview" />}
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: '0.875rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {selectedFile.name}
                </div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', color: 'var(--muted)' }}>
                  {(selectedFile.size / 1024).toFixed(1)} KB
                  {sending && uploadProgress > 0 ? ` — ${uploadProgress}%` : ''}
                </div>
              </div>
            </div>
            <button
              type="button"
              className="nb-btn"
              style={{ minHeight: 36, padding: '4px 8px' }}
              onClick={() => setSelectedFile(null)}
              disabled={sending}
              aria-label="Remove selected image"
            >
              <X size={16} />
            </button>
          </div>
        )}

        <div className="chat-composer">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/gif,image/webp"
            className="sr-only"
            onChange={handleFileChange}
            aria-label="Attach image"
          />
          <button
            type="button"
            className="nb-btn"
            style={{ padding: '10px 12px' }}
            onClick={() => fileInputRef.current?.click()}
            disabled={sending}
            aria-label="Attach image"
            title="Attach image"
          >
            <ImagePlus size={18} />
          </button>

          <label htmlFor="message-composer-input" className="sr-only">
            Message text
          </label>
          <textarea
            ref={textareaRef}
            id="message-composer-input"
            className="chat-textarea"
            placeholder="Write a message..."
            rows={1}
            maxLength={2000}
            value={text}
            onChange={handleTextChange}
            onKeyDown={handleKeyDown}
            disabled={sending}
          />

          <button
            type="submit"
            className="nb-btn nb-btn--cobalt"
            style={{ padding: '10px 14px' }}
            disabled={sending || (!text.trim() && !selectedFile)}
            aria-label="Send message"
          >
            <Send size={18} />
          </button>
        </div>
      </form>

      {showGroupInfo && meta.isGroup && (
        <GroupInfoModal
          conversation={activeConversation}
          currentUserId={user?._id}
          onClose={() => setShowGroupInfo(false)}
          onAddMembers={addMembersToGroup}
          onRenameGroup={renameGroup}
          onRemoveMember={removeGroupMember}
        />
      )}

      {showDeleteConfirm && (
        <DeleteConversationModal
          conversation={activeConversation}
          title={meta.title}
          canDelete={canDelete}
          initialMode="confirm"
          onClose={() => setShowDeleteConfirm(false)}
          onConfirmDelete={deleteConversation}
        />
      )}

      {lightboxImage && (
        <div
          className="chat-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label="Full size image preview"
          onClick={() => setLightboxImage(null)}
        >
          <div className="chat-lightbox__bar" onClick={(e) => e.stopPropagation()}>
            <div>
              <strong style={{ fontFamily: 'var(--font-display)' }}>
                {lightboxImage.senderName}
              </strong>{' '}
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem', color: 'var(--muted)' }}>
                {lightboxImage.time}
              </span>
            </div>
            <button
              type="button"
              className="nb-btn"
              style={{ minHeight: 38, padding: '6px 10px' }}
              onClick={() => setLightboxImage(null)}
              aria-label="Close image preview"
              autoFocus
            >
              <X size={18} />
            </button>
          </div>

          <div className="chat-lightbox__img-wrap">
            <img
              className="chat-lightbox__img"
              src={lightboxImage.url}
              alt={lightboxImage.alt}
              onClick={(e) => e.stopPropagation()}
            />
          </div>

          {lightboxImage.caption && (
            <div className="chat-lightbox__caption" onClick={(e) => e.stopPropagation()}>
              {lightboxImage.caption}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
