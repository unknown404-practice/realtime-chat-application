import mongoose from 'mongoose';
import { Message } from '../models/Message.js';
import { Conversation } from '../models/Conversation.js';
import { AppError } from '../middleware/errorHandler.js';
import { assertMembership } from './conversationService.js';

export async function createMessage({ conversationId, senderId, text = '', image = null }) {
  const conversation = await assertMembership(conversationId, senderId);

  const trimmedText = typeof text === 'string' ? text.trim() : '';
  if (!trimmedText && !image) {
    throw new AppError('Message must contain text or an image', 400);
  }
  if (trimmedText.length > 2000) {
    throw new AppError('Message cannot exceed 2000 characters', 400);
  }

  const message = await Message.create({
    conversation: conversation._id,
    sender: senderId,
    text: trimmedText,
    image: image || null,
  });

  // Update conversation lastMessage, lastActivityAt, and sender's readState
  const now = message.createdAt || new Date();
  const hasReadEntry = (conversation.readStates || []).some(
    (rs) => String(rs.userId) === String(senderId)
  );

  if (hasReadEntry) {
    await Conversation.findOneAndUpdate(
      { _id: conversation._id, 'readStates.userId': senderId },
      {
        $set: {
          lastMessage: message._id,
          lastActivityAt: now,
          'readStates.$.lastReadAt': now,
        },
      }
    );
  } else {
    await Conversation.findByIdAndUpdate(conversation._id, {
      $set: { lastMessage: message._id, lastActivityAt: now },
      $push: { readStates: { userId: senderId, lastReadAt: now } },
    });
  }

  const populated = await Message.findById(message._id)
    .populate('sender', '_id name email avatarColor')
    .lean();

  return { message: populated, conversation };
}

export async function getMessagesPage({ conversationId, userId, before, limit = 30 }) {
  await assertMembership(conversationId, userId);

  const safeLimit = Math.min(Math.max(Number(limit) || 30, 1), 50);
  const query = { conversation: conversationId };

  if (before && typeof before === 'string') {
    const parts = before.split('_');
    if (parts.length === 2) {
      const beforeDate = new Date(parts[0]);
      const beforeId = parts[1];
      if (!Number.isNaN(beforeDate.getTime()) && mongoose.Types.ObjectId.isValid(beforeId)) {
        const oid = new mongoose.Types.ObjectId(beforeId);
        query.$or = [
          { createdAt: { $lt: beforeDate } },
          { createdAt: beforeDate, _id: { $lt: oid } },
        ];
      } else {
        throw new AppError('Invalid pagination cursor', 400);
      }
    } else {
      throw new AppError('Invalid pagination cursor', 400);
    }
  }

  const docs = await Message.find(query)
    .sort({ createdAt: -1, _id: -1 })
    .limit(safeLimit + 1)
    .populate('sender', '_id name email avatarColor')
    .lean();

  const hasMore = docs.length > safeLimit;
  const pageDesc = hasMore ? docs.slice(0, safeLimit) : docs;
  const messages = pageDesc.reverse();

  const nextCursor =
    hasMore && messages.length > 0
      ? `${new Date(messages[0].createdAt).toISOString()}_${messages[0]._id}`
      : null;

  return { messages, hasMore, nextCursor };
}
