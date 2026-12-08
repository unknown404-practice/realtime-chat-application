import mongoose from 'mongoose';
import { Message } from '../models/Message.js';
import { Conversation } from '../models/Conversation.js';
import { AppError } from '../middleware/errorHandler.js';
import { assertMembership, isValidObjectId, upsertReadState } from './conversationService.js';
import { deleteCloudinaryImages } from './uploadService.js';

function populateMessageQuery(query) {
  return query
    .populate('sender', '_id name email avatarColor')
    .populate({
      path: 'replyTo',
      select: '_id text sender deletedAt image',
      populate: { path: 'sender', select: '_id name' },
    });
}

export async function createMessage({
  conversationId,
  senderId,
  text = '',
  image = null,
  replyTo = null,
}) {
  const conversation = await assertMembership(conversationId, senderId);

  const trimmedText = typeof text === 'string' ? text.trim() : '';
  if (!trimmedText && !image) {
    throw new AppError('Message must contain text or an image', 400);
  }
  if (trimmedText.length > 2000) {
    throw new AppError('Message cannot exceed 2000 characters', 400);
  }

  let validReplyTo = null;
  if (replyTo) {
    if (!isValidObjectId(replyTo)) {
      throw new AppError('Invalid replyTo message ID', 400);
    }
    const target = await Message.findOne({ _id: replyTo, conversation: conversation._id })
      .select('_id')
      .lean();
    if (!target) {
      throw new AppError('Reply target message not found in this conversation', 404);
    }
    validReplyTo = target._id;
  }

  const message = await Message.create({
    conversation: conversation._id,
    sender: senderId,
    text: trimmedText,
    image: image || null,
    replyTo: validReplyTo,
  });

  const now = message.createdAt || new Date();
  const updatedConv = await Conversation.findOneAndUpdate(
    { _id: conversation._id, members: senderId },
    { $set: { lastMessage: message._id, lastActivityAt: now } }
  );

  if (!updatedConv) {
    await Message.findByIdAndDelete(message._id).catch(() => {});
    throw new AppError('Conversation not found', 404);
  }

  await upsertReadState(conversation._id, senderId, now);

  const populated = await populateMessageQuery(Message.findById(message._id)).lean();
  return { message: populated, conversation };
}

export async function editMessage({ conversationId, messageId, actorId, text }) {
  await assertMembership(conversationId, actorId);
  if (!isValidObjectId(messageId)) {
    throw new AppError('Invalid message ID', 400);
  }

  const trimmedText = typeof text === 'string' ? text.trim() : '';
  if (!trimmedText) {
    throw new AppError('Message text cannot be empty', 400);
  }
  if (trimmedText.length > 2000) {
    throw new AppError('Message cannot exceed 2000 characters', 400);
  }

  const existing = await Message.findOne({ _id: messageId, conversation: conversationId });
  if (!existing) {
    throw new AppError('Message not found', 404);
  }
  if (existing.deletedAt) {
    throw new AppError('Deleted messages cannot be edited', 400);
  }
  if (String(existing.sender) !== String(actorId)) {
    throw new AppError('Only the sender can edit this message', 403);
  }

  existing.text = trimmedText;
  existing.editedAt = new Date();
  await existing.save();

  const populated = await populateMessageQuery(Message.findById(existing._id)).lean();
  return populated;
}

export async function deleteMessage({ conversationId, messageId, actorId }) {
  const conversation = await assertMembership(conversationId, actorId);
  if (!isValidObjectId(messageId)) {
    throw new AppError('Invalid message ID', 400);
  }

  const existing = await Message.findOne({ _id: messageId, conversation: conversationId });
  if (!existing) {
    throw new AppError('Message not found', 404);
  }

  const isSender = String(existing.sender) === String(actorId);
  const isGroupAdmin =
    conversation.type === 'group' && String(conversation.admin) === String(actorId);
  if (!isSender && !isGroupAdmin) {
    throw new AppError('Only the sender or group admin can delete this message', 403);
  }

  const publicId = existing.image?.publicId || null;
  existing.text = '';
  existing.image = null;
  existing.deletedAt = new Date();
  await existing.save();

  if (publicId) {
    await deleteCloudinaryImages([publicId]).catch(() => {});
  }

  const populated = await populateMessageQuery(Message.findById(existing._id)).lean();
  return populated;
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

  const docs = await populateMessageQuery(
    Message.find(query).sort({ createdAt: -1, _id: -1 }).limit(safeLimit + 1)
  ).lean();

  const hasMore = docs.length > safeLimit;
  const pageDesc = hasMore ? docs.slice(0, safeLimit) : docs;
  const messages = pageDesc.reverse();

  const nextCursor =
    hasMore && messages.length > 0
      ? `${new Date(
          messages[0].createdAt || messages[0]._id.getTimestamp()
        ).toISOString()}_${messages[0]._id}`
      : null;

  return { messages, hasMore, nextCursor };
}
