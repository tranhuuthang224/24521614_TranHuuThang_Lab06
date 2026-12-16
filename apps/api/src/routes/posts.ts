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
const idempotencyCache = new Map<string, SerializedPost>();
const inflightRequests = new Map<string, Promise<SerializedPost>>();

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

function isDuplicateKeyError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: unknown }).code === 11000
  );
}

export function createPostsRouter(): Router {
  const router = Router();
  const pusherClient = createPusherClient();

  /**
   * GET /api/v2/posts (Slide 25 Express 5 Native Async Contract)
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
   * POST /api/v2/posts (Slides 12, 19, 25 & Bonus A1 Slide 36)
   * Race-safe idempotency on `clientRequestId`: intercepts duplicate / concurrent double-submit bursts,
   * short-circuits duplicate DB writes (including MongoDB E11000 unique-index collision), and returns cached HTTP 200.
   */
  router.post('/', verifyFirebaseToken, async (req: Request, res: Response) => {
    const parsed = CreatePostSchema.parse(req.body);
    const user = req.user;
    if (!user) {
      throw new HttpError(401, 'Unauthorized');
    }

    const reqId = parsed.clientRequestId;
    if (reqId) {
      const cached = idempotencyCache.get(reqId);
      if (cached) {
        res.status(200).json(cached);
        return;
      }

      const inflight = inflightRequests.get(reqId);
      if (inflight) {
        const resolved = await inflight;
        res.status(200).json(resolved);
        return;
      }
    }

    const executePersist = async (): Promise<{ doc: SerializedPost; createdNew: boolean }> => {
      if (reqId && isMongoConnected()) {
        const existing = await Post.findOne({ clientRequestId: reqId }).lean();
        if (existing) {
          const serialized: SerializedPost = {
            _id: String(existing._id),
            authorUid: existing.authorUid,
            username: existing.username,
            caption: existing.caption,
            mediaUrl: existing.mediaUrl,
            matchTag: existing.matchTag ?? 'Verified Upload',
            ...(existing.clientRequestId ? { clientRequestId: existing.clientRequestId } : {}),
            verifiedCount: existing.verifiedCount ?? 0,
            likeCount: existing.likeCount ?? 0,
            moderatorVerified: Boolean(existing.moderatorVerified),
            createdAt:
              existing.createdAt instanceof Date
                ? existing.createdAt.toISOString()
                : new Date().toISOString(),
          };
          idempotencyCache.set(reqId, serialized);
          return { doc: serialized, createdNew: false };
        }
      }

      let created: SerializedPost;

      if (isMongoConnected()) {
        try {
          const doc = await Post.create({
            authorUid: user.uid,
            username: user.displayName,
            caption: parsed.caption,
            mediaUrl: parsed.mediaUrl,
            matchTag: parsed.matchTag ?? 'Verified Upload',
            ...(reqId ? { clientRequestId: reqId } : {}),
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
        } catch (err) {
          if (reqId && isDuplicateKeyError(err)) {
            const existing = await Post.findOne({ clientRequestId: reqId }).lean();
            if (existing) {
              const serialized: SerializedPost = {
                _id: String(existing._id),
                authorUid: existing.authorUid,
                username: existing.username,
                caption: existing.caption,
                mediaUrl: existing.mediaUrl,
                matchTag: existing.matchTag ?? 'Verified Upload',
                ...(existing.clientRequestId ? { clientRequestId: existing.clientRequestId } : {}),
                verifiedCount: existing.verifiedCount ?? 0,
                likeCount: existing.likeCount ?? 0,
                moderatorVerified: Boolean(existing.moderatorVerified),
                createdAt:
                  existing.createdAt instanceof Date
                    ? existing.createdAt.toISOString()
                    : new Date().toISOString(),
              };
              idempotencyCache.set(reqId, serialized);
              return { doc: serialized, createdNew: false };
            }
          }
          throw err;
        }
      } else {
        created = {
          _id: `post-${crypto.randomUUID()}`,
          authorUid: user.uid,
          username: user.displayName,
          caption: parsed.caption,
          mediaUrl: parsed.mediaUrl,
          matchTag: parsed.matchTag ?? 'Verified Upload',
          ...(reqId ? { clientRequestId: reqId } : {}),
          verifiedCount: 0,
          likeCount: 0,
          moderatorVerified: false,
          createdAt: new Date().toISOString(),
        };
        memoryPosts.unshift(created);
      }

      if (reqId) {
        idempotencyCache.set(reqId, created);
      }

      if (pusherClient) {
        await pusherClient.trigger('posts', 'inserted', created);
      }

      return { doc: created, createdNew: true };
    };

    if (reqId) {
      const promise = executePersist().then((r) => r.doc);
      inflightRequests.set(reqId, promise);
      try {
        const doc = await promise;
        res.status(201).json(doc);
      } finally {
        inflightRequests.delete(reqId);
      }
      return;
    }

    const { doc, createdNew } = await executePersist();
    res.status(createdNew ? 201 : 200).json(doc);
  });

  /**
   * PATCH /api/v2/posts/:id/engage (Homework 1 atomic engagement persistence)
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
  idempotencyCache.clear();
  inflightRequests.clear();
}
