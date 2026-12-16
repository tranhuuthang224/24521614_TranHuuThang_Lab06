import crypto from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import mongoose from 'mongoose';
import Pusher from 'pusher';
import { z } from 'zod';
import { verifyFirebaseToken } from '../middleware/auth';
import { HttpError } from '../middleware/errorHandler';
import { Post } from '../models/Post';

export const CreatePostSchema = z.object({
  caption: z
    .string()
    .trim()
    .min(3, 'Caption must be at least 3 characters.')
    .max(1000, 'Caption must be at most 1000 characters.'),
  mediaUrl: z.string().url('mediaUrl must be a valid URL.'),
  matchTag: z.string().trim().min(1).max(60).optional(),
  clientRequestId: z.string().trim().min(4).max(80).optional(),
});

export const EngagePostSchema = z.object({
  action: z.enum(['like', 'verify']),
});

export interface SerializedPost {
  _id: string;
  authorUid: string;
  username: string;
  caption: string;
  mediaUrl: string;
  matchTag: string;
  clientRequestId?: string;
  verifiedCount: number;
  likeCount: number;
  moderatorVerified: boolean;
  createdAt: string;
}

const memoryPosts: SerializedPost[] = [];

function createPusherClient(): Pusher | null {
  if (
    process.env.PUSHER_APP_ID &&
    process.env.PUSHER_KEY &&
    process.env.PUSHER_SECRET &&
    process.env.PUSHER_CLUSTER
  ) {
    return new Pusher({
      appId: process.env.PUSHER_APP_ID,
      key: process.env.PUSHER_KEY,
      secret: process.env.PUSHER_SECRET,
      cluster: process.env.PUSHER_CLUSTER,
      useTLS: true,
    });
  }
  return null;
}

function isMongoConnected(): boolean {
  return mongoose.connection.readyState === 1;
}

export function createPostsRouter(): Router {
  const router = Router();
  const pusherClient = createPusherClient();

  /**
   * GET /api/v2/posts (Slide 25 Express 5 Native Async Contract)
   * Uses Mongoose 8 `.sort({ createdAt: -1 }).limit(20).lean()` when MongoDB is connected.
   */
  router.get('/', async (_req: Request, res: Response) => {
    if (isMongoConnected()) {
      const docs = await Post.find().sort({ createdAt: -1 }).limit(20).lean();
      res.json(docs);
      return;
    }

    const sorted = [...memoryPosts]
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .slice(0, 20);
    res.json(sorted);
  });

  /**
   * POST /api/v2/posts (Slides 12, 19 & 25)
   * Protected by Firebase Bearer Token Guard; idempotent on `clientRequestId`;
   * persists lightweight JSON metadata & CDN URL and broadcasts Pusher delta.
   */
  router.post('/', verifyFirebaseToken, async (req: Request, res: Response) => {
    const parsed = CreatePostSchema.parse(req.body);
    const user = req.user;
    if (!user) {
      throw new HttpError(401, 'Unauthorized');
    }

    if (parsed.clientRequestId) {
      if (isMongoConnected()) {
        const existing = await Post.findOne({
          clientRequestId: parsed.clientRequestId,
        }).lean();
        if (existing) {
          res.status(200).json(existing);
          return;
        }
      } else {
        const existing = memoryPosts.find(
          (item) => item.clientRequestId === parsed.clientRequestId,
        );
        if (existing) {
          res.status(200).json(existing);
          return;
        }
      }
    }

    let created: SerializedPost;

    if (isMongoConnected()) {
      const doc = await Post.create({
        authorUid: user.uid,
        username: user.displayName,
        caption: parsed.caption,
        mediaUrl: parsed.mediaUrl,
        matchTag: parsed.matchTag ?? 'Verified Upload',
        ...(parsed.clientRequestId ? { clientRequestId: parsed.clientRequestId } : {}),
      });
      const obj = doc.toObject();
      created = {
        _id: String(obj._id),
        authorUid: obj.authorUid,
        username: obj.username,
        caption: obj.caption,
        mediaUrl: obj.mediaUrl,
        matchTag: obj.matchTag ?? 'Verified Upload',
        ...(obj.clientRequestId ? { clientRequestId: obj.clientRequestId } : {}),
        verifiedCount: obj.verifiedCount ?? 0,
        likeCount: obj.likeCount ?? 0,
        moderatorVerified: Boolean(obj.moderatorVerified),
        createdAt:
          obj.createdAt instanceof Date
            ? obj.createdAt.toISOString()
            : new Date().toISOString(),
      };
    } else {
      created = {
        _id: `post-${crypto.randomUUID()}`,
        authorUid: user.uid,
        username: user.displayName,
        caption: parsed.caption,
        mediaUrl: parsed.mediaUrl,
        matchTag: parsed.matchTag ?? 'Verified Upload',
        ...(parsed.clientRequestId ? { clientRequestId: parsed.clientRequestId } : {}),
        verifiedCount: 0,
        likeCount: 0,
        moderatorVerified: false,
        createdAt: new Date().toISOString(),
      };
      memoryPosts.unshift(created);
    }

    if (pusherClient) {
      await pusherClient.trigger('posts', 'inserted', created);
    }

    res.status(201).json(created);
  });

  /**
   * PATCH /api/v2/posts/:id/engage (Homework 1 atomic engagement persistence)
   * Protected by Firebase Bearer Token; performs atomic `$inc` on `likeCount` or `verifiedCount`.
   */
  router.patch('/:id/engage', verifyFirebaseToken, async (req: Request, res: Response) => {
    const postId = req.params.id;
    if (typeof postId !== 'string' || !postId) {
      throw new HttpError(400, 'Invalid post identifier.');
    }

    const { action } = EngagePostSchema.parse(req.body);
    const incField = action === 'like' ? 'likeCount' : 'verifiedCount';

    if (isMongoConnected()) {
      const updated = await Post.findByIdAndUpdate(
        postId,
        { $inc: { [incField]: 1 } },
        { new: true, runValidators: true },
      ).lean();
      if (!updated) {
        throw new HttpError(404, 'Post not found.');
      }
      res.json(updated);
      return;
    }

    const found = memoryPosts.find((item) => item._id === postId);
    if (!found) {
      throw new HttpError(404, 'Post not found.');
    }
    if (action === 'like') {
      found.likeCount += 1;
    } else {
      found.verifiedCount += 1;
    }
    res.json(found);
  });

  return router;
}

export function clearMemoryPostsForTests(): void {
  memoryPosts.length = 0;
}
