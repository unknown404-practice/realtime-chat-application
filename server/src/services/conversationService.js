import mongoose from 'mongoose';
import { Conversation, buildDirectKey } from '../models/Conversation.js';
import { Message } from '../models/Message.js';
import { User } from '../models/User.js';
import { AppError } from '../middleware/errorHandler.js';
import { deleteCloudinaryImages } from './uploadService.js';

export function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(String(id));
}

export async function assertMembership(conversationId, userId) {
  if (!isValidObjectId(conversationId)) {
    throw new AppError('Invalid conversation ID', 400);
  }
  const conversation = await Conversation.findById(conversationId);
  if (!conversation) {
    throw new AppError('Conversation not found', 404);
  }
  const isMember = conversation.members.some((m) => String(m) === String(userId));
  if (!isMember) {
    throw new AppError('Access denied: not a member of this conversation', 403);
  }
  return conversation;
}

export async function computeUnreadCount(conversation, userId) {
  const readEntry = (conversation.readStates || []).find(
    (rs) => String(rs.userId) === String(userId)
  );
  const lastReadAt = readEntry?.lastReadAt || new Date(0);
  return Message.countDocuments({
    conversation: conversation._id,
    sender: { $ne: userId },
    createdAt: { $gt: lastReadAt },
  });
}

export async function formatConversationForUser(conversationDoc, userId) {
  const populated = await Conversation.findById(conversationDoc._id)
    .populate('members', '_id name email avatarColor')
    .populate('admin', '_id name email avatarColor')
    .populate({
      path: 'lastMessage',
      populate: { path: 'sender', select: '_id name email avatarColor' },
    })
    .lean();

  if (!populated) return null;
  const unreadCount = await computeUnreadCount(populated, userId);
  return { ...populated, unreadCount };
}

export async function listUserConversations(userId) {
  const conversations = await Conversation.find({ members: userId })
    .sort({ lastActivityAt: -1, updatedAt: -1 })
    .populate('members', '_id name email avatarColor')
    .populate('admin', '_id name email avatarColor')
    .populate({
      path: 'lastMessage',
      populate: { path: 'sender', select: '_id name email avatarColor' },
    })
    .lean();

  const withUnread = await Promise.all(
    conversations.map(async (conv) => ({
      ...conv,
      unreadCount: await computeUnreadCount(conv, userId),
    }))
  );

  return withUnread;
}

export async function findOrCreateDirectConversation(currentUserId, targetUserId) {
  if (!isValidObjectId(targetUserId)) {
    throw new AppError('Invalid target user ID', 400);
  }
  if (String(currentUserId) === String(targetUserId)) {
    throw new AppError('Cannot start a direct conversation with yourself', 400);
  }

  const targetUser = await User.findById(targetUserId).select('_id');
  if (!targetUser) {
    throw new AppError('Target user not found', 404);
  }

  const directKey = buildDirectKey(currentUserId, targetUserId);
  let existing = await Conversation.findOne({ type: 'direct', directKey });
  if (existing) {
    return {
      conversation: await formatConversationForUser(existing, currentUserId),
      created: false,
    };
  }

  const now = new Date();
  try {
    const createdConv = await Conversation.create({
      type: 'direct',
      members: [currentUserId, targetUserId],
      directKey,
      lastActivityAt: now,
      readStates: [
        { userId: currentUserId, lastReadAt: now },
        { userId: targetUserId, lastReadAt: new Date(0) },
      ],
    });
    return {
      conversation: await formatConversationForUser(createdConv, currentUserId),
      created: true,
    };
  } catch (err) {
    if (err?.code === 11000) {
      existing = await Conversation.findOne({ type: 'direct', directKey });
      if (existing) {
        return {
          conversation: await formatConversationForUser(existing, currentUserId),
          created: false,
        };
      }
    }
    throw err;
  }
}

export async function markConversationRead(conversationId, userId) {
  await assertMembership(conversationId, userId);
  const now = new Date();

  const updated = await Conversation.findOneAndUpdate(
    { _id: conversationId, 'readStates.userId': userId },
    { $set: { 'readStates.$.lastReadAt': now } },
    { new: true }
  );

  if (!updated) {
    await Conversation.findByIdAndUpdate(conversationId, {
      $push: { readStates: { userId, lastReadAt: now } },
    });
  }

  return { conversationId: String(conversationId), lastReadAt: now.toISOString(), unreadCount: 0 };
}

export async function createGroupConversation(creatorId, { name, memberIds }) {
  const trimmedName = typeof name === 'string' ? name.trim() : '';
  if (!trimmedName || trimmedName.length < 2 || trimmedName.length > 80) {
    throw new AppError('Group name must be between 2 and 80 characters', 400);
  }
  if (!Array.isArray(memberIds)) {
    throw new AppError('memberIds must be an array', 400);
  }

  const uniqueIds = Array.from(new Set([String(creatorId), ...memberIds.map(String)]));
  for (const id of uniqueIds) {
    if (!isValidObjectId(id)) {
      throw new AppError('Invalid member ID in memberIds', 400);
    }
  }
  if (uniqueIds.length < 2) {
    throw new AppError('A group must have at least 2 members', 400);
  }

  const existingUsersCount = await User.countDocuments({ _id: { $in: uniqueIds } });
  if (existingUsersCount !== uniqueIds.length) {
    throw new AppError('One or more selected users do not exist', 404);
  }

  const now = new Date();
  const readStates = uniqueIds.map((uid) => ({
    userId: uid,
    lastReadAt: String(uid) === String(creatorId) ? now : new Date(0),
  }));

  const group = await Conversation.create({
    type: 'group',
    name: trimmedName,
    members: uniqueIds,
    admin: creatorId,
    lastActivityAt: now,
    readStates,
  });

  return formatConversationForUser(group, creatorId);
}

export async function addGroupMembers(conversationId, actorId, memberIds) {
  const conversation = await assertMembership(conversationId, actorId);
  if (conversation.type !== 'group') {
    throw new AppError('Members can only be added to group conversations', 400);
  }
  if (String(conversation.admin) !== String(actorId)) {
    throw new AppError('Only the group admin can add members', 403);
  }
  if (!Array.isArray(memberIds) || memberIds.length === 0) {
    throw new AppError('At least one member ID is required', 400);
  }

  const existingSet = new Set(conversation.members.map(String));
  const newIds = Array.from(new Set(memberIds.map(String))).filter((id) => !existingSet.has(id));
  for (const id of newIds) {
    if (!isValidObjectId(id)) {
      throw new AppError('Invalid member ID', 400);
    }
  }

  if (newIds.length > 0) {
    const validCount = await User.countDocuments({ _id: { $in: newIds } });
    if (validCount !== newIds.length) {
      throw new AppError('One or more users do not exist', 404);
    }

    await Conversation.findByIdAndUpdate(conversationId, {
      $addToSet: { members: { $each: newIds } },
      $push: {
        readStates: {
          $each: newIds.map((uid) => ({ userId: uid, lastReadAt: new Date(0) })),
        },
      },
    });
  }

  const updated = await Conversation.findById(conversationId);
  return {
    conversation: await formatConversationForUser(updated, actorId),
    addedUserIds: newIds,
  };
}

export async function deleteConversation(conversationId, actorId) {
  const conversation = await assertMembership(conversationId, actorId);

  if (conversation.type === 'group') {
    if (!conversation.admin || String(conversation.admin) !== String(actorId)) {
      throw new AppError('Only the group admin can delete this group', 403);
    }
  }

  const imageMessages = await Message.find({
    conversation: conversation._id,
    'image.publicId': { $exists: true, $ne: null },
  })
    .select('image.publicId')
    .lean();

  const publicIds = imageMessages.map((m) => m.image?.publicId).filter(Boolean);
  const memberIds = conversation.members.map((m) => String(m));
  const deletedId = String(conversation._id);

  const deleted = await Conversation.findByIdAndDelete(conversation._id);
  if (!deleted) {
    throw new AppError('Conversation not found', 404);
  }
  await Message.deleteMany({ conversation: conversation._id });

  // Best-effort external asset cleanup after DB deletion succeeds
  await deleteCloudinaryImages(publicIds).catch(() => {});

  return {
    conversationId: deletedId,
    memberIds,
    type: conversation.type,
  };
}
