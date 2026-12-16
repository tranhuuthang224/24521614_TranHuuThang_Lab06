import mongoose from 'mongoose';
import Pusher from 'pusher';
import { Post } from '../models/Post';

/**
 * Bonus Homework 2 (Advanced A2 — Slide 37):
 * MongoDB 8 Change Streams bridge piping `fullDocument` inserts into Pusher channels.
 * Gracefully no-ops if MongoDB is disconnected or running without a replica set.
 */
export function startPostChangeStreamBridge(pusher: Pusher | null): () => Promise<void> {
  if (!pusher || mongoose.connection.readyState !== 1) {
    return async () => undefined;
  }

  try {
    const stream = Post.watch([{ $match: { operationType: 'insert' } }], {
      fullDocument: 'updateLookup',
    });

    stream.on('change', (event: { fullDocument?: Record<string, unknown> }) => {
      if (event.fullDocument) {
        void pusher.trigger('posts', 'inserted', event.fullDocument).catch((err: unknown) => {
          console.error('[change-stream] Pusher broadcast failed:', err);
        });
      }
    });

    stream.on('error', (err: unknown) => {
      console.error('[change-stream] Stream closed (replica set required):', err);
    });

    return async () => {
      await stream.close();
    };
  } catch {
    return async () => undefined;
  }
}
