import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { requireAuth } from '../middleware/auth.js';
import {
  addGroupMembers,
  assertMembership,
  createGroupConversation,
  deleteConversation,
  findOrCreateDirectConversation,
  formatConversationForUser,
  listUserConversations,
  markConversationRead,
  removeGroupMember,
  renameGroupConversation,
} from '../services/conversationService.js';
import {
  createMessage,
  deleteMessage,
  editMessage,
  getMessagesPage,
} from '../services/messageService.js';
import { uploadImageMiddleware } from '../middleware/upload.js';
import { deleteCloudinaryImages, uploadImageBuffer } from '../services/uploadService.js';

const router = Router();

const messageLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: process.env.NODE_ENV === 'test' ? 1000 : 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many messages sent, please slow down' },
});

const uploadLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: process.env.NODE_ENV === 'test' ? 1000 : 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many image uploads, please wait a moment' },
});

router.use(requireAuth);

router.get('/', async (req, res, next) => {
  try {
    const conversations = await listUserConversations(req.user._id);
    return res.status(200).json({ conversations });
  } catch (err) {
    next(err);
  }
});

router.post('/direct', async (req, res, next) => {
  try {
    const { targetUserId } = req.body || {};
    const { conversation, created } = await findOrCreateDirectConversation(
      req.user._id,
      targetUserId
    );
    if (created) {
      const io = req.app.get('io');
      if (io) {
        const { unreadCount: _ignored, ...safeConv } = conversation;
        io.to(`user:${req.user._id}`).emit('conversation:created', { conversation });
        io.to(`user:${targetUserId}`).emit('conversation:created', {
          conversation: { ...safeConv, unreadCount: 0 },
        });
      }
    }
    return res.status(created ? 201 : 200).json({ conversation });
  } catch (err) {
    next(err);
  }
});

router.post('/group', async (req, res, next) => {
  try {
    const { name, memberIds } = req.body || {};
    const conversation = await createGroupConversation(req.user._id, { name, memberIds });

    const io = req.app.get('io');
    if (io) {
      for (const member of conversation.members) {
        io.to(`user:${member._id}`).emit('conversation:created', { conversation });
      }
    }

    return res.status(201).json({ conversation });
  } catch (err) {
    next(err);
  }
});

router.post('/:conversationId/members', async (req, res, next) => {
  try {
    const { memberIds } = req.body || {};
    const { conversation, addedUserIds } = await addGroupMembers(
      req.params.conversationId,
      req.user._id,
      memberIds
    );

    const io = req.app.get('io');
    if (io) {
      const addedSet = new Set(addedUserIds.map(String));
      const { unreadCount: _ignored, ...safeConversation } = conversation;
      for (const uid of addedUserIds) {
        io.to(`user:${uid}`).emit('conversation:created', {
          conversation: { ...safeConversation, unreadCount: 0 },
        });
      }
      for (const member of conversation.members) {
        const mid = String(member._id);
        if (!addedSet.has(mid)) {
          io.to(`user:${mid}`).emit('conversation:updated', {
            conversationId: String(conversation._id),
            conversation: safeConversation,
          });
        }
      }
    }

    return res.status(200).json({ conversation });
  } catch (err) {
    next(err);
  }
});

router.patch('/:conversationId', async (req, res, next) => {
  try {
    const conversation = await renameGroupConversation(
      req.params.conversationId,
      req.user._id,
      req.body?.name
    );
    const io = req.app.get('io');
    if (io) {
      const { unreadCount: _ignored, ...safeConv } = conversation;
      for (const member of conversation.members) {
        io.to(`user:${member._id}`).emit('conversation:updated', {
          conversationId: String(conversation._id),
          conversation: safeConv,
        });
      }
    }
    return res.status(200).json({ conversation });
  } catch (err) {
    next(err);
  }
});

router.delete('/:conversationId/members/:userId', async (req, res, next) => {
  try {
    const result = await removeGroupMember(
      req.params.conversationId,
      req.user._id,
      req.params.userId
    );
    const io = req.app.get('io');
    if (io) {
      io.in(`user:${result.removedUserId}`).socketsLeave(`conv:${result.conversationId}`);
      io.to(`user:${result.removedUserId}`).emit('conversation:deleted', {
        conversationId: result.conversationId,
      });
      if (!result.deleted && result.conversation) {
        const { unreadCount: _ignored, ...safeConv } = result.conversation;
        for (const uid of result.remainingMemberIds) {
          io.to(`user:${uid}`).emit('conversation:updated', {
            conversationId: result.conversationId,
            conversation: safeConv,
          });
        }
      }
    }
    return res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/:conversationId', async (req, res, next) => {
  try {
    const conv = await assertMembership(req.params.conversationId, req.user._id);
    const conversation = await formatConversationForUser(conv, req.user._id);
    return res.status(200).json({ conversation });
  } catch (err) {
    next(err);
  }
});

router.patch('/:conversationId', async (req, res, next) => {
  try {
    const conversation = await renameGroupConversation(
      req.params.conversationId,
      req.user._id,
      req.body?.name
    );
    const io = req.app.get('io');
    if (io) {
      const { unreadCount: _ignored, ...safeConv } = conversation;
      for (const member of conversation.members) {
        io.to(`user:${member._id}`).emit('conversation:updated', {
          conversationId: String(conversation._id),
          conversation: safeConv,
        });
      }
    }
    return res.status(200).json({ conversation });
  } catch (err) {
    next(err);
  }
});

router.delete('/:conversationId/members/:userId', async (req, res, next) => {
  try {
    const result = await removeGroupMember(
      req.params.conversationId,
      req.user._id,
      req.params.userId
    );
    const io = req.app.get('io');
    if (io) {
      io.in(`user:${result.removedUserId}`).socketsLeave(`conv:${result.conversationId}`);
      io.to(`user:${result.removedUserId}`).emit('conversation:deleted', {
        conversationId: result.conversationId,
      });
      if (!result.deleted && result.conversation) {
        const { unreadCount: _ignored, ...safeConv } = result.conversation;
        for (const uid of result.remainingMemberIds) {
          io.to(`user:${uid}`).emit('conversation:updated', {
            conversationId: result.conversationId,
            conversation: safeConv,
          });
        }
      }
    }
    return res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

router.delete('/:conversationId', async (req, res, next) => {
  try {
    const result = await deleteConversation(req.params.conversationId, req.user._id);

    const typingTracker = req.app.get('typingTracker');
    if (typingTracker) {
      typingTracker.clearConversationTyping(result.conversationId);
    }

    const io = req.app.get('io');
    if (io) {
      for (const memberId of result.memberIds) {
        io.to(`user:${memberId}`).emit('conversation:deleted', {
          conversationId: result.conversationId,
          deletedBy: String(req.user._id),
        });
      }
      if (typeof io.in === 'function') {
        io.in(`conv:${result.conversationId}`).socketsLeave(`conv:${result.conversationId}`);
      }
    }

    return res.status(200).json({
      deleted: true,
      conversationId: result.conversationId,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/:conversationId/read', async (req, res, next) => {
  try {
    const result = await markConversationRead(req.params.conversationId, req.user._id);
    const io = req.app.get('io');
    if (io) {
      io.to(`user:${req.user._id}`).emit('conversation:read', result);
    }
    return res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/:conversationId/messages', async (req, res, next) => {
  try {
    const { before, limit } = req.query;
    const page = await getMessagesPage({
      conversationId: req.params.conversationId,
      userId: req.user._id,
      before,
      limit,
    });
    return res.status(200).json(page);
  } catch (err) {
    next(err);
  }
});

router.post('/:conversationId/messages', messageLimiter, async (req, res, next) => {
  try {
    const { text, replyTo, clientTempId } = req.body || {};
    const { message, conversation } = await createMessage({
      conversationId: req.params.conversationId,
      senderId: req.user._id,
      text,
      replyTo,
    });

    const outgoing = clientTempId ? { ...message, clientTempId } : message;
    const typingTracker = req.app.get('typingTracker');
    if (typingTracker) {
      typingTracker.clearUserTyping(conversation._id, req.user._id);
    }

    const io = req.app.get('io');
    if (io) {
      io.to(`conv:${conversation._id}`).emit('message:new', { message: outgoing });
      for (const memberId of conversation.members) {
        io.to(`user:${memberId}`).emit('conversation:updated', {
          conversationId: String(conversation._id),
          lastMessage: outgoing,
          lastActivityAt: message.createdAt,
          senderId: String(req.user._id),
        });
      }
    }

    return res.status(201).json({ message: outgoing });
  } catch (err) {
    next(err);
  }
});

router.patch('/:conversationId/messages/:messageId', async (req, res, next) => {
  try {
    const message = await editMessage({
      conversationId: req.params.conversationId,
      messageId: req.params.messageId,
      actorId: req.user._id,
      text: req.body?.text,
    });
    const io = req.app.get('io');
    if (io) {
      io.to(`conv:${req.params.conversationId}`).emit('message:updated', { message });
    }
    return res.status(200).json({ message });
  } catch (err) {
    next(err);
  }
});

router.delete('/:conversationId/messages/:messageId', async (req, res, next) => {
  try {
    const message = await deleteMessage({
      conversationId: req.params.conversationId,
      messageId: req.params.messageId,
      actorId: req.user._id,
    });
    const io = req.app.get('io');
    if (io) {
      io.to(`conv:${req.params.conversationId}`).emit('message:deleted', { message });
    }
    return res.status(200).json({ message });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/:conversationId/messages/image',
  uploadLimiter,
  async (req, res, next) => {
    try {
      await assertMembership(req.params.conversationId, req.user._id);
      next();
    } catch (err) {
      next(err);
    }
  },
  uploadImageMiddleware,
  async (req, res, next) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'Image file is required' });
      }

      const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
      if (rawText.length > 2000) {
        return res.status(400).json({ error: 'Message cannot exceed 2000 characters' });
      }

      const image = await uploadImageBuffer(req.file.buffer);
      let result;
      try {
        result = await createMessage({
          conversationId: req.params.conversationId,
          senderId: req.user._id,
          text: rawText,
          image,
        });
      } catch (err) {
        await deleteCloudinaryImages([image.publicId]).catch(() => {});
        throw err;
      }
      const { message, conversation } = result;

      const typingTracker = req.app.get('typingTracker');
      if (typingTracker) {
        typingTracker.clearUserTyping(conversation._id, req.user._id);
      }

      const io = req.app.get('io');
      if (io) {
        io.to(`conv:${conversation._id}`).emit('message:new', { message });
        for (const memberId of conversation.members) {
          io.to(`user:${memberId}`).emit('conversation:updated', {
            conversationId: String(conversation._id),
            lastMessage: message,
            lastActivityAt: message.createdAt,
            senderId: String(req.user._id),
          });
        }
      }

      return res.status(201).json({ message });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
