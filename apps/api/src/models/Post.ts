import mongoose, { type InferSchemaType, type Model } from 'mongoose';

const { Schema } = mongoose;

/**
 * Exercise 1.2 & Sprint 2 Code Contract (Slides 11 & 25):
 * Mongoose 8 Post schema with explicit `timestamps: true` and descending `createdAt` indexes.
 * Zero legacy callbacks, zero GridFS binary storage.
 */
export const PostSchema = new Schema(
  {
    authorUid: { type: String, required: true, index: true },
    username: { type: String, required: true, trim: true, maxlength: 80 },
    caption: { type: String, required: true, trim: true, maxlength: 1000 },
    mediaUrl: { type: String, required: true, trim: true },
    matchTag: { type: String, trim: true, maxlength: 60, default: 'General Evidence' },
    clientRequestId: { type: String, trim: true, maxlength: 80, sparse: true, unique: true },
    verifiedCount: { type: Number, default: 0, min: 0 },
    likeCount: { type: Number, default: 0, min: 0 },
    moderatorVerified: { type: Boolean, default: false },
  },
  { timestamps: true },
);

PostSchema.index({ createdAt: -1 });
PostSchema.index({ authorUid: 1, createdAt: -1 });

export type PostAttrs = InferSchemaType<typeof PostSchema>;

export const Post: Model<PostAttrs> =
  (mongoose.models.Post as Model<PostAttrs> | undefined) ??
  mongoose.model<PostAttrs>('Post', PostSchema);
