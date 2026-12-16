import mongoose, { type InferSchemaType, type Model } from 'mongoose';

const { Schema } = mongoose;

/**
 * Homework 3 (Slides 21 & 32): Mongoose 8 Man Dan FC Match Result Schema
 * Explicit `timestamps: true` and descending `matchday` index for fast streak computation.
 */
export const ManDanMatchSchema = new Schema(
  {
    matchday: { type: Number, required: true, min: 1 },
    opponent: { type: String, required: true, trim: true, maxlength: 80 },
    venue: { type: String, enum: ['Home', 'Away'], required: true, default: 'Home' },
    goalsFor: { type: Number, required: true, min: 0, max: 30 },
    goalsAgainst: { type: Number, required: true, min: 0, max: 30 },
    result: { type: String, enum: ['L', 'D', 'W'], required: true },
    playedAt: { type: Date, required: true, default: () => new Date() },
  },
  { timestamps: true },
);

ManDanMatchSchema.index({ matchday: -1 });

export type ManDanMatchAttrs = InferSchemaType<typeof ManDanMatchSchema>;

export const ManDanMatch: Model<ManDanMatchAttrs> =
  (mongoose.models.ManDanMatch as Model<ManDanMatchAttrs> | undefined) ??
  mongoose.model<ManDanMatchAttrs>('ManDanMatch', ManDanMatchSchema);
