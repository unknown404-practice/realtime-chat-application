import { Router } from 'express';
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
} from '../services/conversationService.js';
import { createMessage, getMessagesPage } from '../services/messageService.js';
import { uploadImageMiddleware } from '../middleware/upload.js';
import { uploadImageBuffer } from '../services/uploadService.js';

const router = Router();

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
      for (const uid of addedUserIds) {
        io.to(`user:${uid}`).emit('conversation:created', { conversation });
      }
      for (const member of conversation.members) {
        io.to(`user:${member._id}`).emit('conversation:updated', {
          conversationId: String(conversation._id),
          conversation,
        });
      }
    }

    return res.status(200).json({ conversation });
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

router.post('/:conversationId/messages', async (req, res, next) => {
  try {
    const { text } = req.body || {};
    const { message, conversation } = await createMessage({
      conversationId: req.params.conversationId,
      senderId: req.user._id,
      text,
    });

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
});

router.post(
  '/:conversationId/messages/image',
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

      const image = await uploadImageBuffer(req.file.buffer);
      const { message, conversation } = await createMessage({
        conversationId: req.params.conversationId,
        senderId: req.user._id,
        text: req.body?.text || '',
        image,
      });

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
