import mongoose from 'mongoose';

const readStateSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    lastReadAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const conversationSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['direct', 'group'],
      required: true,
      default: 'direct',
    },
    name: {
      type: String,
      trim: true,
      maxlength: [80, 'Group name must be at most 80 characters'],
      default: '',
    },
    members: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
      },
    ],
    directKey: {
      type: String,
      unique: true,
      sparse: true,
    },
    admin: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    lastMessage: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Message',
      default: null,
    },
    lastActivityAt: {
      type: Date,
      default: Date.now,
    },
    readStates: [readStateSchema],
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

conversationSchema.index({ members: 1, lastActivityAt: -1 });

export function buildDirectKey(userIdA, userIdB) {
  return [String(userIdA), String(userIdB)].sort().join(':');
}

export const Conversation =
  mongoose.models.Conversation || mongoose.model('Conversation', conversationSchema);
