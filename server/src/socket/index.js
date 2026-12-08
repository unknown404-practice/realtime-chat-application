import { Server } from 'socket.io';
import { corsOptionsDelegate } from '../config/cors.js';
import { env } from '../config/env.js';
import { verifyToken } from '../middleware/auth.js';
import { User } from '../models/User.js';
import { assertMembership, getContactUserIds } from '../services/conversationService.js';
import { createMessage } from '../services/messageService.js';
import { PresenceStore } from './presenceStore.js';
import { logInfo } from '../utils/logger.js';

const DEFAULT_TYPING_TIMEOUT_MS = 5000;

export function attachSocketServer(httpServer, app, options = {}) {
  const presenceStore = new PresenceStore();
  const typingTimeoutMs = options.typingTimeoutMs ?? DEFAULT_TYPING_TIMEOUT_MS;
  // Map<conversationId, Map<userId, Map<socketId, { timer, name, memberIds }>>>
  const activeTypers = new Map();

  const io = new Server(httpServer, {
    cors: corsOptionsDelegate,
  });

  if (env.redisUrl) {
    (async () => {
      try {
        const [{ createClient }, { createAdapter }] = await Promise.all([
          import('redis'),
          import('@socket.io/redis-adapter'),
        ]);
        const pubClient = createClient({ url: env.redisUrl });
        const subClient = pubClient.duplicate();
        await Promise.all([pubClient.connect(), subClient.connect()]);
        io.adapter(createAdapter(pubClient, subClient));
        logInfo('socket_redis_adapter_enabled');
      } catch (err) {
        logInfo('socket_redis_adapter_fallback', { reason: err?.message });
      }
    })();
  }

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
      const user = await User.findById(payload.sub)
        .select('_id name email avatarColor tokenVersion')
        .lean();
      if (!user) {
        return next(new Error('Invalid or expired token'));
      }
      if (typeof payload.tv === 'number' && payload.tv !== (user.tokenVersion ?? 0)) {
        return next(new Error('Invalid or expired token'));
      }
      socket.user = {
        _id: String(user._id),
        name: user.name,
        email: user.email,
        avatarColor: user.avatarColor,
      };
      socket.tokenExp = payload.exp || null;
      next();
    } catch {
      next(new Error('Invalid or expired token'));
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.user._id;
    const joinedTypingConvs = new Set();
    const sendTimestamps = [];

    const ensureTokenNotExpired = () => {
      if (socket.tokenExp && Date.now() >= socket.tokenExp * 1000) {
        socket.emit('auth:expired', { error: 'Session expired' });
        socket.disconnect(true);
        return false;
      }
      return true;
    };

    const getScopedOnlineIds = async () => {
      const contactIds = await getContactUserIds(userId);
      const contactSet = new Set(contactIds);
      return presenceStore
        .getOnlineUserIds()
        .filter((id) => id === userId || contactSet.has(id));
    };

    socket.join(`user:${userId}`);
    const becameOnline = presenceStore.addSocket(userId, socket.id);

    socket.on('presence:sync', async (payloadOrAck, maybeAck) => {
      const ack = typeof payloadOrAck === 'function' ? payloadOrAck : maybeAck;
      try {
        const onlineUserIds = await getScopedOnlineIds();
        socket.emit('presence:state', { onlineUserIds });
        if (typeof ack === 'function') ack({ ok: true, onlineUserIds });
      } catch {
        if (typeof ack === 'function') ack({ ok: false, onlineUserIds: [] });
      }
    });

    socket.on('conversation:join', async (payload, ack) => {
      try {
        if (!ensureTokenNotExpired()) return;
        const conversationId = payload?.conversationId;
        const conversation = await assertMembership(conversationId, userId);
        const cid = String(conversation._id);
        await socket.join(`conv:${cid}`);
        if (typeof ack === 'function') ack({ ok: true, conversationId: cid });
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
        if (!ensureTokenNotExpired()) {
          if (typeof ack === 'function') ack({ ok: false, error: 'Session expired' });
          return;
        }
        if (process.env.NODE_ENV !== 'test') {
          const now = Date.now();
          while (sendTimestamps.length > 0 && now - sendTimestamps[0] > 10000) {
            sendTimestamps.shift();
          }
          if (sendTimestamps.length >= 30) {
            if (typeof ack === 'function') {
              ack({ ok: false, error: 'Rate limit exceeded, please slow down' });
            }
            return;
          }
          sendTimestamps.push(now);
        }
        const { conversationId, text, replyTo, clientTempId } = payload || {};
        const { message, conversation } = await createMessage({
          conversationId,
          senderId: userId,
          text,
          replyTo,
        });

        const outgoing = clientTempId ? { ...message, clientTempId } : message;
        const cid = String(conversation._id);
        joinedTypingConvs.delete(cid);
        clearUserTyping(cid, userId);

        io.to(`conv:${cid}`).emit('message:new', { message: outgoing });
        for (const memberId of conversation.members) {
          io.to(`user:${memberId}`).emit('conversation:updated', {
            conversationId: cid,
            lastMessage: outgoing,
            lastActivityAt: message.createdAt,
            senderId: userId,
          });
        }

        if (typeof ack === 'function') ack({ ok: true, message: outgoing });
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

    socket.on('disconnect', async () => {
      for (const cid of joinedTypingConvs) {
        clearSocketTyping(cid, userId, socket.id);
      }
      joinedTypingConvs.clear();

      const becameOffline = presenceStore.removeSocket(userId, socket.id);
      if (becameOffline) {
        try {
          const contactIds = await getContactUserIds(userId);
          for (const contactId of contactIds) {
            io.to(`user:${contactId}`).emit('presence:update', { userId, isOnline: false });
          }
        } catch {
          // Ignore DB disconnect cleanup errors
        }
      }
    });

    (async () => {
      try {
        const scopedOnline = await getScopedOnlineIds();
        socket.emit('presence:state', { onlineUserIds: scopedOnline });
        if (becameOnline) {
          const contactIds = await getContactUserIds(userId);
          for (const contactId of contactIds) {
            io.to(`user:${contactId}`).emit('presence:update', { userId, isOnline: true });
          }
        }
      } catch {
        socket.emit('presence:state', { onlineUserIds: [] });
      }
    })();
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
