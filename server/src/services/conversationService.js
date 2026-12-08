import mongoose from 'mongoose';
import { Conversation, buildDirectKey } from '../models/Conversation.js';
import { Message } from '../models/Message.js';
import { ReadState } from '../models/ReadState.js';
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

export async function getContactUserIds(userId) {
  const members = await Conversation.distinct('members', { members: userId });
  return members.map((id) => String(id)).filter((id) => id !== String(userId));
}

export async function upsertReadState(conversationId, userId, lastReadAt = new Date()) {
  return ReadState.findOneAndUpdate(
    { conversation: conversationId, user: userId },
    { $max: { lastReadAt } },
    { upsert: true, new: true }
  );
}

export async function computeUnreadCount(conversation, userId) {
  const readState = await ReadState.findOne({
    conversation: conversation._id,
    user: userId,
  }).lean();
  const legacyEntry = (conversation.readStates || []).find(
    (rs) => String(rs.userId) === String(userId)
  );
  const lastReadAt = readState?.lastReadAt || legacyEntry?.lastReadAt || new Date(0);
  return Message.countDocuments({
    conversation: conversation._id,
    sender: { $ne: userId },
    createdAt: { $gt: lastReadAt },
  });
}

async function computeUnreadCountsBatch(conversations, userId) {
  if (!conversations.length) return new Map();

  const convIds = conversations.map((c) => c._id);
  const readStates = await ReadState.find({
    conversation: { $in: convIds },
    user: userId,
  }).lean();

  const readMap = new Map(readStates.map((rs) => [String(rs.conversation), rs.lastReadAt]));
  const userOid = new mongoose.Types.ObjectId(String(userId));

  const branches = conversations.map((conv) => {
    const cidStr = String(conv._id);
    const legacyEntry = (conv.readStates || []).find(
      (rs) => String(rs.userId) === String(userId)
    );
    const lastReadAt = readMap.get(cidStr) || legacyEntry?.lastReadAt || new Date(0);
    return {
      case: { $eq: ['$conversation', conv._id] },
      then: { $gt: ['$createdAt', lastReadAt] },
    };
  });

  const rows = await Message.aggregate([
    {
      $match: {
        conversation: { $in: convIds },
        sender: { $ne: userOid },
      },
    },
    {
      $match: {
        $expr: {
          $switch: {
            branches,
            default: false,
          },
        },
      },
    },
    {
      $group: {
        _id: '$conversation',
        count: { $sum: 1 },
      },
    },
  ]);

  return new Map(rows.map((r) => [String(r._id), r.count]));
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

export async function listUserConversations(userId, { limit = 50, before } = {}) {
  const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 100);
  const filter = { members: userId };
  if (before) {
    const beforeDate = new Date(before);
    if (!Number.isNaN(beforeDate.getTime())) {
      filter.lastActivityAt = { $lt: beforeDate };
    }
  }

  const conversations = await Conversation.find(filter)
    .sort({ lastActivityAt: -1, updatedAt: -1 })
    .limit(safeLimit)
    .populate('members', '_id name email avatarColor')
    .populate('admin', '_id name email avatarColor')
    .populate({
      path: 'lastMessage',
      populate: { path: 'sender', select: '_id name email avatarColor' },
    })
    .lean();

  const unreadMap = await computeUnreadCountsBatch(conversations, userId);
  return conversations.map((conv) => ({
    ...conv,
    unreadCount: unreadMap.get(String(conv._id)) || 0,
  }));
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
    });
    await Promise.all([
      upsertReadState(createdConv._id, currentUserId, now),
      upsertReadState(createdConv._id, targetUserId, new Date(0)),
    ]);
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
  await upsertReadState(conversationId, userId, now);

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
  const group = await Conversation.create({
    type: 'group',
    name: trimmedName,
    members: uniqueIds,
    admin: creatorId,
    lastActivityAt: now,
  });

  await Promise.all(
    uniqueIds.map((uid) =>
      upsertReadState(group._id, uid, String(uid) === String(creatorId) ? now : new Date(0))
    )
  );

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
    });
    await Promise.all(newIds.map((uid) => upsertReadState(conversationId, uid, new Date(0))));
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

  const deletedId = String(conversation._id);
  const memberIds = conversation.members.map((m) => String(m));
  const deleteFilter = {
    _id: conversation._id,
    members: actorId,
    ...(conversation.type === 'group' ? { admin: actorId } : {}),
  };

  const deleted = await Conversation.findOneAndDelete(deleteFilter);
  if (!deleted) {
    throw new AppError('Conversation not found', 404);
  }

  const imageMessages = await Message.find({
    conversation: conversation._id,
    'image.publicId': { $exists: true, $ne: null },
  })
    .select('image.publicId')
    .lean();

  const publicIds = imageMessages.map((m) => m.image?.publicId).filter(Boolean);
  await Promise.all([
    Message.deleteMany({ conversation: conversation._id }),
    ReadState.deleteMany({ conversation: conversation._id }),
  ]);

  // Best-effort external asset cleanup after DB deletion succeeds
  await deleteCloudinaryImages(publicIds).catch(() => {});

  return {
    conversationId: deletedId,
    memberIds,
    type: conversation.type,
  };
}

export async function renameGroupConversation(conversationId, actorId, name) {
  const conversation = await assertMembership(conversationId, actorId);
  if (conversation.type !== 'group') {
    throw new AppError('Only group conversations can be renamed', 400);
  }
  if (String(conversation.admin) !== String(actorId)) {
    throw new AppError('Only the group admin can rename this group', 403);
  }
  const trimmedName = typeof name === 'string' ? name.trim() : '';
  if (!trimmedName || trimmedName.length < 2 || trimmedName.length > 80) {
    throw new AppError('Group name must be between 2 and 80 characters', 400);
  }

  await Conversation.findByIdAndUpdate(conversation._id, { $set: { name: trimmedName } });
  const updated = await Conversation.findById(conversation._id);
  return formatConversationForUser(updated, actorId);
}

export async function removeGroupMember(conversationId, actorId, targetUserId) {
  if (!isValidObjectId(targetUserId)) {
    throw new AppError('Invalid target user ID', 400);
  }
  const conversation = await assertMembership(conversationId, actorId);
  if (conversation.type !== 'group') {
    throw new AppError('Members can only be removed from group conversations', 400);
  }

  const isSelf = String(actorId) === String(targetUserId);
  const isAdmin = String(conversation.admin) === String(actorId);
  if (!isSelf && !isAdmin) {
    throw new AppError('Only the group admin can remove other members', 403);
  }

  const isTargetMember = conversation.members.some((m) => String(m) === String(targetUserId));
  if (!isTargetMember) {
    throw new AppError('User is not a member of this group', 404);
  }

  const remainingMembers = conversation.members
    .map((m) => String(m))
    .filter((id) => id !== String(targetUserId));

  // If the last member leaves, delete the entire group cleanly
  if (remainingMembers.length === 0) {
    const deleted = await Conversation.findOneAndDelete({ _id: conversation._id });
    if (deleted) {
      const imageMessages = await Message.find({
        conversation: conversation._id,
        'image.publicId': { $exists: true, $ne: null },
      })
        .select('image.publicId')
        .lean();
      const publicIds = imageMessages.map((m) => m.image?.publicId).filter(Boolean);
      await Promise.all([
        Message.deleteMany({ conversation: conversation._id }),
        ReadState.deleteMany({ conversation: conversation._id }),
      ]);
      await deleteCloudinaryImages(publicIds).catch(() => {});
    }
    return {
      deleted: true,
      conversationId: String(conversation._id),
      removedUserId: String(targetUserId),
      remainingMemberIds: [],
      conversation: null,
    };
  }

  const nextAdmin =
    String(conversation.admin) === String(targetUserId)
      ? remainingMembers[0]
      : conversation.admin;

  await Conversation.findByIdAndUpdate(conversation._id, {
    $pull: { members: targetUserId },
    $set: { admin: nextAdmin },
  });
  await ReadState.deleteOne({ conversation: conversation._id, user: targetUserId });

  const updated = await Conversation.findById(conversation._id);
  const formatted = await formatConversationForUser(updated, remainingMembers[0]);
  return {
    deleted: false,
    conversationId: String(conversation._id),
    removedUserId: String(targetUserId),
    remainingMemberIds: remainingMembers,
    conversation: formatted,
  };
}
