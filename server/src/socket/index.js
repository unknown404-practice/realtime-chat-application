import { Server } from 'socket.io';
import { corsOptionsDelegate } from '../config/cors.js';
import { verifyToken } from '../middleware/auth.js';
import { User } from '../models/User.js';
import { assertMembership } from '../services/conversationService.js';
import { createMessage } from '../services/messageService.js';
import { PresenceStore } from './presenceStore.js';

export function attachSocketServer(httpServer, app) {
  const presenceStore = new PresenceStore();

  const io = new Server(httpServer, {
    cors: corsOptionsDelegate,
  });

  if (app) {
    app.set('io', io);
    app.set('presenceStore', presenceStore);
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
    const typingConversations = new Set();

    socket.join(`user:${userId}`);
    const becameOnline = presenceStore.addSocket(userId, socket.id);
    socket.emit('presence:state', { onlineUserIds: presenceStore.getOnlineUserIds() });
    if (becameOnline) {
      socket.broadcast.emit('presence:update', { userId, isOnline: true });
    }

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
        if (typingConversations.delete(cid)) {
          socket.to(`conv:${cid}`).emit('typing:update', {
            conversationId: cid,
            userId,
            name: socket.user.name,
            isTyping: false,
          });
        }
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
        if (typingConversations.delete(cid)) {
          socket.to(`conv:${cid}`).emit('typing:update', {
            conversationId: cid,
            userId,
            name: socket.user.name,
            isTyping: false,
          });
        }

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
        await assertMembership(conversationId, userId);
        const cid = String(conversationId);
        typingConversations.add(cid);
        socket.to(`conv:${cid}`).emit('typing:update', {
          conversationId: cid,
          userId,
          name: socket.user.name,
          isTyping: true,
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
        typingConversations.delete(cid);
        socket.to(`conv:${cid}`).emit('typing:update', {
          conversationId: cid,
          userId,
          name: socket.user.name,
          isTyping: false,
        });
      } catch {
        // Ignore
      }
    });

    socket.on('disconnect', () => {
      for (const cid of typingConversations) {
        socket.to(`conv:${cid}`).emit('typing:update', {
          conversationId: cid,
          userId,
          name: socket.user.name,
          isTyping: false,
        });
      }
      typingConversations.clear();

      const becameOffline = presenceStore.removeSocket(userId, socket.id);
      if (becameOffline) {
        io.emit('presence:update', { userId, isOnline: false });
      }
    });
  });

  return io;
}
