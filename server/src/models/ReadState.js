import mongoose from 'mongoose';

const readStateSchema = new mongoose.Schema(
  {
    conversation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Conversation',
      required: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    lastReadAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: false,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

readStateSchema.index({ conversation: 1, user: 1 }, { unique: true });

export const ReadState =
  mongoose.models.ReadState || mongoose.model('ReadState', readStateSchema);
