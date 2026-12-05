import { Server } from 'socket.io';
import { corsOptionsDelegate } from '../config/cors.js';
import { verifyToken } from '../middleware/auth.js';
import { User } from '../models/User.js';
import { assertMembership } from '../services/conversationService.js';
import { createMessage } from '../services/messageService.js';
import { PresenceStore } from './presenceStore.js';

const DEFAULT_TYPING_TIMEOUT_MS = 5000;

export function attachSocketServer(httpServer, app, options = {}) {
  const presenceStore = new PresenceStore();
  const typingTimeoutMs = options.typingTimeoutMs ?? DEFAULT_TYPING_TIMEOUT_MS;
  // Map<conversationId, Map<userId, Map<socketId, { timer, name, memberIds }>>>
  const activeTypers = new Map();

  const io = new Server(httpServer, {
    cors: corsOptionsDelegate,
  });

  function clearUserTyping(conversationId, userId) {
    const cid = String(conversationId);
    const uid = String(userId);
    const byUser = activeTypers.get(cid);
    if (!byUser) return false;
    const bySocket = byUser.get(uid);
    if (!bySocket || bySocket.size === 0) return false;

    let sampleEntry = null;
    for (const entry of bySocket.values()) {
      clearTimeout(entry.timer);
      if (!sampleEntry) sampleEntry = entry;
    }

    byUser.delete(uid);
    if (byUser.size === 0) {
      activeTypers.delete(cid);
    }

    if (sampleEntry) {
      emitTypingToMembers({
        conversationId: cid,
        userId: uid,
        name: sampleEntry.name,
        memberIds: sampleEntry.memberIds,
        isTyping: false,
      });
    }
    return true;
  }

  function clearConversationTyping(conversationId) {
    const cid = String(conversationId);
    const byUser = activeTypers.get(cid);
    if (!byUser) return;
    for (const bySocket of byUser.values()) {
      for (const entry of bySocket.values()) {
        clearTimeout(entry.timer);
      }
    }
    activeTypers.delete(cid);
  }

  if (app) {
    app.set('io', io);
    app.set('presenceStore', presenceStore);
    app.set('typingTracker', { clearUserTyping, clearConversationTyping });
  }

  function emitTypingToMembers({ conversationId, userId, name, memberIds, isTyping }) {
    const cid = String(conversationId);
    const uid = String(userId);
    const payload = {
      conversationId: cid,
      userId: uid,
      name,
      isTyping,
    };

    if (Array.isArray(memberIds) && memberIds.length > 0) {
      for (const memberId of memberIds) {
        const mid = String(memberId?._id || memberId);
        if (mid !== uid) {
          io.to(`user:${mid}`).emit('typing:update', payload);
        }
      }
      return;
    }

    io.to(`conv:${cid}`).emit('typing:update', payload);
  }

  function clearSocketTyping(conversationId, userId, socketId) {
    const cid = String(conversationId);
    const uid = String(userId);
    const byUser = activeTypers.get(cid);
    if (!byUser) return false;
    const bySocket = byUser.get(uid);
    if (!bySocket) return false;

    const entry = bySocket.get(socketId);
    if (!entry) return false;

    clearTimeout(entry.timer);
    bySocket.delete(socketId);

    if (bySocket.size === 0) {
      byUser.delete(uid);
      if (byUser.size === 0) {
        activeTypers.delete(cid);
      }
      emitTypingToMembers({
        conversationId: cid,
        userId: uid,
        name: entry.name,
        memberIds: entry.memberIds,
        isTyping: false,
      });
      return true;
    }

    return false;
  }

  function startSocketTyping({ conversationId, userId, socketId, name, memberIds }) {
    const cid = String(conversationId);
    const uid = String(userId);

    let byUser = activeTypers.get(cid);
    if (!byUser) {
      byUser = new Map();
      activeTypers.set(cid, byUser);
    }

    let bySocket = byUser.get(uid);
    const wasTyping = Boolean(bySocket && bySocket.size > 0);
    if (!bySocket) {
      bySocket = new Map();
      byUser.set(uid, bySocket);
    }

    const existing = bySocket.get(socketId);
    if (existing) {
      clearTimeout(existing.timer);
    }

    const timer = setTimeout(() => {
      clearSocketTyping(cid, uid, socketId);
    }, typingTimeoutMs);

    bySocket.set(socketId, { timer, name, memberIds });

    if (!wasTyping) {
      emitTypingToMembers({
        conversationId: cid,
        userId: uid,
        name,
        memberIds,
        isTyping: true,
      });
    }
  }

  io.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        (socket.handshake.headers?.authorization || '').replace(/^Bearer\s+/i, '');
      if (!token) {
        return next(new Error('Authentication required'));
      }
      const payload = verifyToken(token);
      const user = await User.findById(payload.sub).select('_id name email avatarColor');
      if (!user) {
        return next(new Error('Invalid or expired token'));
      }
      socket.user = {
        _id: String(user._id),
        name: user.name,
        email: user.email,
        avatarColor: user.avatarColor,
      };
      next();
    } catch {
      next(new Error('Invalid or expired token'));
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.user._id;
    const joinedTypingConvs = new Set();

    socket.join(`user:${userId}`);
    const becameOnline = presenceStore.addSocket(userId, socket.id);
    socket.emit('presence:state', { onlineUserIds: presenceStore.getOnlineUserIds() });
    if (becameOnline) {
      socket.broadcast.emit('presence:update', { userId, isOnline: true });
    }

    socket.on('presence:sync', (ack) => {
      const onlineUserIds = presenceStore.getOnlineUserIds();
      socket.emit('presence:state', { onlineUserIds });
      if (typeof ack === 'function') ack({ ok: true, onlineUserIds });
    });

    socket.on('conversation:join', async (payload, ack) => {
      try {
        const conversationId = payload?.conversationId;
        await assertMembership(conversationId, userId);
        await socket.join(`conv:${conversationId}`);
        if (typeof ack === 'function') ack({ ok: true, conversationId: String(conversationId) });
      } catch (err) {
        if (typeof ack === 'function') {
          ack({ ok: false, error: err?.message || 'Unable to join conversation' });
        }
      }
    });

    socket.on('conversation:leave', async (payload, ack) => {
      const conversationId = payload?.conversationId;
      if (conversationId) {
        const cid = String(conversationId);
        joinedTypingConvs.delete(cid);
        clearSocketTyping(cid, userId, socket.id);
        await socket.leave(`conv:${cid}`);
      }
      if (typeof ack === 'function') ack({ ok: true });
    });

    socket.on('message:send', async (payload, ack) => {
      try {
        const { conversationId, text } = payload || {};
        const { message, conversation } = await createMessage({
          conversationId,
          senderId: userId,
          text,
        });

        const cid = String(conversation._id);
        joinedTypingConvs.delete(cid);
        clearUserTyping(cid, userId);

        io.to(`conv:${cid}`).emit('message:new', { message });
        for (const memberId of conversation.members) {
          io.to(`user:${memberId}`).emit('conversation:updated', {
            conversationId: cid,
            lastMessage: message,
            lastActivityAt: message.createdAt,
            senderId: userId,
          });
        }

        if (typeof ack === 'function') ack({ ok: true, message });
      } catch (err) {
        if (typeof ack === 'function') {
          ack({ ok: false, error: err?.message || 'Failed to send message' });
        }
      }
    });

    socket.on('typing:start', async (payload) => {
      try {
        const conversationId = payload?.conversationId;
        if (!conversationId) return;
        const conversation = await assertMembership(conversationId, userId);
        if (!socket.connected) return;
        const cid = String(conversation._id);
        joinedTypingConvs.add(cid);
        startSocketTyping({
          conversationId: cid,
          userId,
          socketId: socket.id,
          name: socket.user.name,
          memberIds: conversation.members,
        });
      } catch {
        // Ignore unauthorized typing events
      }
    });

    socket.on('typing:stop', async (payload) => {
      try {
        const conversationId = payload?.conversationId;
        if (!conversationId) return;
        const cid = String(conversationId);
        joinedTypingConvs.delete(cid);
        clearSocketTyping(cid, userId, socket.id);
      } catch {
        // Ignore
      }
    });

    socket.on('disconnect', () => {
      for (const cid of joinedTypingConvs) {
        clearSocketTyping(cid, userId, socket.id);
      }
      joinedTypingConvs.clear();

      const becameOffline = presenceStore.removeSocket(userId, socket.id);
      if (becameOffline) {
        io.emit('presence:update', { userId, isOnline: false });
      }
    });
  });

  io.engine.on('close', () => {
    for (const byUser of activeTypers.values()) {
      for (const bySocket of byUser.values()) {
        for (const entry of bySocket.values()) {
          clearTimeout(entry.timer);
        }
      }
    }
    activeTypers.clear();
  });

  return io;
}
