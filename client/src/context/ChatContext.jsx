import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { conversationsApi } from '../api/chatApi.js';
import { getApiErrorMessage } from '../api/client.js';
import { useAuth } from './AuthContext.jsx';
import { useSocket } from './SocketContext.jsx';

const ChatContext = createContext(null);

function mergeUniqueMessages(existing = [], incoming = [], prepend = false) {
  const byId = new Map();
  const ordered = prepend ? [...incoming, ...existing] : [...existing, ...incoming];
  for (const msg of ordered) {
    if (msg && msg._id) {
      byId.set(msg._id, msg);
    }
  }
  return Array.from(byId.values()).sort((a, b) => {
    const tA = new Date(a.createdAt).getTime();
    const tB = new Date(b.createdAt).getTime();
    if (tA !== tB) return tA - tB;
    return String(a._id).localeCompare(String(b._id));
  });
}

export function ChatProvider({ children }) {
  const { user, isAuthenticated } = useAuth();
  const { socket, connectionStatus } = useSocket();

  const [conversations, setConversations] = useState([]);
  const [convsLoading, setConvsLoading] = useState(false);
  const [convsError, setConvsError] = useState('');

  const [activeConversationId, setActiveConversationId] = useState(null);
  const [messagesByConv, setMessagesByConv] = useState({});
  const [paginationByConv, setPaginationByConv] = useState({});
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [messagesError, setMessagesError] = useState('');
  const [loadingOlder, setLoadingOlder] = useState(false);

  const [typingByConv, setTypingByConv] = useState({});
  const activeConvRef = useRef(null);
  activeConvRef.current = activeConversationId;

  const fetchConversations = useCallback(async () => {
    if (!isAuthenticated) return;
    setConvsLoading(true);
    setConvsError('');
    try {
      const data = await conversationsApi.list();
      setConversations(data.conversations || []);
    } catch (err) {
      setConvsError(getApiErrorMessage(err, 'Failed to load conversations'));
    } finally {
      setConvsLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) {
      setConversations([]);
      setActiveConversationId(null);
      setMessagesByConv({});
      setPaginationByConv({});
      setTypingByConv({});
      return;
    }
    fetchConversations();
  }, [isAuthenticated, fetchConversations]);

  // Rejoin active room & reconcile on socket reconnect
  useEffect(() => {
    if (!socket || connectionStatus !== 'connected') return;
    fetchConversations();
    const activeId = activeConvRef.current;
    if (activeId) {
      socket.emit('conversation:join', { conversationId: activeId });
      conversationsApi
        .getMessages(activeId, { limit: 30 })
        .then((page) => {
          setMessagesByConv((prev) => ({
            ...prev,
            [activeId]: mergeUniqueMessages(prev[activeId], page.messages || []),
          }));
        })
        .catch(() => {});
    }
  }, [socket, connectionStatus, fetchConversations]);

  // Socket listeners
  useEffect(() => {
    if (!socket) return;

    const handleNewMessage = ({ message }) => {
      const cid = String(message.conversation);
      setMessagesByConv((prev) => ({
        ...prev,
        [cid]: mergeUniqueMessages(prev[cid], [message]),
      }));

      // If user is currently viewing this conversation, mark it read
      if (activeConvRef.current === cid && String(message.sender?._id || message.sender) !== String(user?._id)) {
        conversationsApi.markRead(cid).catch(() => {});
      }
    };

    const handleConversationUpdated = ({ conversationId, lastMessage, lastActivityAt, senderId, conversation }) => {
      setConversations((prev) => {
        const idx = prev.findIndex((c) => c._id === conversationId);
        if (idx === -1) {
          fetchConversations();
          return prev;
        }
        const current = prev[idx];
        const isViewing = activeConvRef.current === conversationId;
        const isSelf = String(senderId) === String(user?._id);
        const nextUnread =
          conversation?.unreadCount !== undefined
            ? conversation.unreadCount
            : isViewing || isSelf
              ? 0
              : (current.unreadCount || 0) + (lastMessage ? 1 : 0);

        const updated = {
          ...(conversation || current),
          lastMessage: lastMessage || current.lastMessage,
          lastActivityAt: lastActivityAt || current.lastActivityAt,
          unreadCount: nextUnread,
        };
        const rest = prev.filter((c) => c._id !== conversationId);
        return [updated, ...rest];
      });
    };

    const handleConversationCreated = ({ conversation }) => {
      setConversations((prev) => {
        if (prev.some((c) => c._id === conversation._id)) return prev;
        return [conversation, ...prev];
      });
    };

    const handleConversationRead = ({ conversationId }) => {
      setConversations((prev) =>
        prev.map((c) => (c._id === conversationId ? { ...c, unreadCount: 0 } : c))
      );
    };

    const handleConversationDeleted = ({ conversationId }) => {
      const targetId = String(conversationId);
      setConversations((prev) => prev.filter((c) => String(c._id) !== targetId));
      setMessagesByConv((prev) => {
        if (!(targetId in prev)) return prev;
        const next = { ...prev };
        delete next[targetId];
        return next;
      });
      setPaginationByConv((prev) => {
        if (!(targetId in prev)) return prev;
        const next = { ...prev };
        delete next[targetId];
        return next;
      });
      setTypingByConv((prev) => {
        if (!(targetId in prev)) return prev;
        const next = { ...prev };
        delete next[targetId];
        return next;
      });
      if (String(activeConvRef.current) === targetId) {
        setActiveConversationId(null);
      }
    };

    const handleTypingUpdate = ({ conversationId, userId, name, isTyping }) => {
      if (String(userId) === String(user?._id)) return;
      setTypingByConv((prev) => {
        const current = prev[conversationId] || {};
        const next = { ...current };
        if (isTyping) {
          next[userId] = name;
        } else {
          delete next[userId];
        }
        return { ...prev, [conversationId]: next };
      });
    };

    socket.on('message:new', handleNewMessage);
    socket.on('conversation:updated', handleConversationUpdated);
    socket.on('conversation:created', handleConversationCreated);
    socket.on('conversation:read', handleConversationRead);
    socket.on('conversation:deleted', handleConversationDeleted);
    socket.on('typing:update', handleTypingUpdate);

    return () => {
      socket.off('message:new', handleNewMessage);
      socket.off('conversation:updated', handleConversationUpdated);
      socket.off('conversation:created', handleConversationCreated);
      socket.off('conversation:read', handleConversationRead);
      socket.off('conversation:deleted', handleConversationDeleted);
      socket.off('typing:update', handleTypingUpdate);
    };
  }, [socket, user?._id, fetchConversations]);

  const openConversation = useCallback(
    async (conversationId) => {
      const prevId = activeConvRef.current;
      if (prevId && prevId !== conversationId && socket) {
        socket.emit('conversation:leave', { conversationId: prevId });
      }

      setActiveConversationId(conversationId);
      if (!conversationId) return;

      setMessagesError('');
      setMessagesLoading(true);

      if (socket) {
        socket.emit('conversation:join', { conversationId });
      }

      try {
        const page = await conversationsApi.getMessages(conversationId, { limit: 30 });
        if (activeConvRef.current !== conversationId) return;
        setMessagesByConv((prev) => ({
          ...prev,
          [conversationId]: mergeUniqueMessages(prev[conversationId], page.messages || []),
        }));
        setPaginationByConv((prev) => ({
          ...prev,
          [conversationId]: { hasMore: page.hasMore, nextCursor: page.nextCursor },
        }));

        await conversationsApi.markRead(conversationId);
        setConversations((prev) =>
          prev.map((c) => (c._id === conversationId ? { ...c, unreadCount: 0 } : c))
        );
      } catch (err) {
        if (activeConvRef.current === conversationId) {
          setMessagesError(getApiErrorMessage(err, 'Failed to load messages'));
        }
      } finally {
        if (activeConvRef.current === conversationId) {
          setMessagesLoading(false);
        }
      }
    },
    [socket]
  );

  const loadOlderMessages = useCallback(async (conversationId) => {
    const pageInfo = paginationByConv[conversationId];
    if (!pageInfo?.hasMore || !pageInfo?.nextCursor || loadingOlder) return;

    setLoadingOlder(true);
    try {
      const page = await conversationsApi.getMessages(conversationId, {
        before: pageInfo.nextCursor,
        limit: 30,
      });
      setMessagesByConv((prev) => ({
        ...prev,
        [conversationId]: mergeUniqueMessages(prev[conversationId], page.messages || [], true),
      }));
      setPaginationByConv((prev) => ({
        ...prev,
        [conversationId]: { hasMore: page.hasMore, nextCursor: page.nextCursor },
      }));
      return page.messages?.length || 0;
    } finally {
      setLoadingOlder(false);
    }
  }, [paginationByConv, loadingOlder]);

  const sendTextMessage = useCallback(
    async (conversationId, text) => {
      if (socket && connectionStatus === 'connected') {
        const ack = await new Promise((resolve) => {
          socket.emit('message:send', { conversationId, text }, (res) => resolve(res));
        });
        if (!ack?.ok) {
          throw new Error(ack?.error || 'Failed to send message');
        }
        setMessagesByConv((prev) => ({
          ...prev,
          [conversationId]: mergeUniqueMessages(prev[conversationId], [ack.message]),
        }));
        return ack.message;
      }

      const data = await conversationsApi.sendMessage(conversationId, text);
      setMessagesByConv((prev) => ({
        ...prev,
        [conversationId]: mergeUniqueMessages(prev[conversationId], [data.message]),
      }));
      return data.message;
    },
    [socket, connectionStatus]
  );

  const sendImageMessage = useCallback(async (conversationId, file, text, onProgress) => {
    try {
      const data = await conversationsApi.sendImageMessage(conversationId, file, text, onProgress);
      setMessagesByConv((prev) => ({
        ...prev,
        [conversationId]: mergeUniqueMessages(prev[conversationId], [data.message]),
      }));
      return data.message;
    } catch (err) {
      throw new Error(getApiErrorMessage(err, 'Failed to upload image'));
    }
  }, []);

  const startDirectChat = useCallback(
    async (targetUserId) => {
      const data = await conversationsApi.findOrCreateDirect(targetUserId);
      const conv = data.conversation;
      setConversations((prev) => {
        if (prev.some((c) => c._id === conv._id)) return prev;
        return [conv, ...prev];
      });
      await openConversation(conv._id);
      return conv;
    },
    [openConversation]
  );

  const createGroup = useCallback(
    async (name, memberIds) => {
      const data = await conversationsApi.createGroup({ name, memberIds });
      const conv = data.conversation;
      setConversations((prev) => {
        if (prev.some((c) => c._id === conv._id)) return prev;
        return [conv, ...prev];
      });
      await openConversation(conv._id);
      return conv;
    },
    [openConversation]
  );

  const addMembersToGroup = useCallback(async (conversationId, memberIds) => {
    const data = await conversationsApi.addGroupMembers(conversationId, memberIds);
    const updated = data.conversation;
    setConversations((prev) => prev.map((c) => (c._id === updated._id ? updated : c)));
    return updated;
  }, []);

  const deleteConversation = useCallback(
    async (conversationId) => {
      const targetId = String(conversationId);
      const removeLocally = () => {
        setConversations((prev) => prev.filter((c) => String(c._id) !== targetId));
        setMessagesByConv((prev) => {
          if (!(targetId in prev)) return prev;
          const next = { ...prev };
          delete next[targetId];
          return next;
        });
        setPaginationByConv((prev) => {
          if (!(targetId in prev)) return prev;
          const next = { ...prev };
          delete next[targetId];
          return next;
        });
        setTypingByConv((prev) => {
          if (!(targetId in prev)) return prev;
          const next = { ...prev };
          delete next[targetId];
          return next;
        });
        if (String(activeConvRef.current) === targetId) {
          setActiveConversationId(null);
        }
      };

      try {
        await conversationsApi.deleteConversation(conversationId);
        if (socket && activeConvRef.current === conversationId) {
          socket.emit('conversation:leave', { conversationId });
        }
        removeLocally();
      } catch (err) {
        if (err?.response?.status === 404) {
          removeLocally();
          return;
        }
        throw err;
      }
    },
    [socket]
  );

  const activeConversation = conversations.find((c) => c._id === activeConversationId) || null;

  return (
    <ChatContext.Provider
      value={{
        conversations,
        convsLoading,
        convsError,
        activeConversationId,
        activeConversation,
        messages: messagesByConv[activeConversationId] || [],
        pagination: paginationByConv[activeConversationId] || { hasMore: false, nextCursor: null },
        messagesLoading,
        messagesError,
        loadingOlder,
        typingUsers: Object.values(typingByConv[activeConversationId] || {}),
        fetchConversations,
        openConversation,
        loadOlderMessages,
        sendTextMessage,
        sendImageMessage,
        startDirectChat,
        createGroup,
        addMembersToGroup,
        deleteConversation,
      }}
    >
      {children}
    </ChatContext.Provider>
  );
}

export function useChat() {
  const ctx = useContext(ChatContext);
  if (!ctx) throw new Error('useChat must be used inside ChatProvider');
  return ctx;
}
