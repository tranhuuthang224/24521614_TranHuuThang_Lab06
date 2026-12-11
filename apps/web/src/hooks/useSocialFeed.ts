import { useCallback, useEffect, useState } from 'react';
import Pusher from 'pusher-js';
import { PostSchema, type Post } from '../types/post';

export interface PusherChannelLike {
  bind: (eventName: string, callback: (data: unknown) => void) => void;
  unbind_all: () => void;
}

export interface PusherClientLike {
  subscribe: (channelName: string) => PusherChannelLike;
  unsubscribe: (channelName: string) => void;
  disconnect: () => void;
}

export interface UseSocialFeedOptions {
  pusherKey?: string;
  pusherCluster?: string;
  createPusher?: (key: string, options: { cluster: string }) => PusherClientLike;
}

/**
 * Exercise 0.2 & Sprint 1 Code Contract (Slides 8, 9 & 23):
 * Real-Time Delta Feed Sync with strict Zod runtime validation, `_id` deduplication,
 * zero full-feed refetches, and deterministic unmount teardown (`unbind_all`, `unsubscribe`, `disconnect`).
 */
export function useSocialFeed(
  initialPosts: Post[],
  options: UseSocialFeedOptions = {},
) {
  const [posts, setPosts] = useState<Post[]>(initialPosts);

  const pusherKey = options.pusherKey ?? import.meta.env.VITE_PUSHER_KEY ?? '';
  const pusherCluster =
    options.pusherCluster ?? import.meta.env.VITE_PUSHER_CLUSTER ?? 'ap1';
  const createPusher = options.createPusher;

  const prependPost = useCallback((rawDoc: unknown): boolean => {
    const parsed = PostSchema.safeParse(rawDoc);
    if (!parsed.success) return false;
    const doc = parsed.data;
    setPosts((prev) => (prev.some((p) => p._id === doc._id) ? prev : [doc, ...prev]));
    return true;
  }, []);

  const replacePosts = useCallback((nextPosts: Post[]): void => {
    setPosts((prev) => {
      const merged: Post[] = [];
      const seen = new Set<string>();
      for (const item of [...nextPosts, ...prev]) {
        if (!seen.has(item._id)) {
          seen.add(item._id);
          merged.push(item);
        }
      }
      return merged;
    });
  }, []);

  useEffect(() => {
    if (!pusherKey && !createPusher) {
      return undefined;
    }

    const pusher: PusherClientLike = createPusher
      ? createPusher(pusherKey || 'test-key', { cluster: pusherCluster })
      : new Pusher(pusherKey, { cluster: pusherCluster });

    const channel = pusher.subscribe('posts');
    channel.bind('inserted', (rawDoc: unknown) => {
      const parsed = PostSchema.safeParse(rawDoc);
      if (!parsed.success) return;
      const doc = parsed.data;
      setPosts((prev) => (prev.some((p) => p._id === doc._id) ? prev : [doc, ...prev]));
    });

    return () => {
      channel.unbind_all();
      pusher.unsubscribe('posts');
      pusher.disconnect();
    };
  }, [pusherKey, pusherCluster, createPusher]);

  return {
    posts,
    setPosts,
    prependPost,
    replacePosts,
  };
}

/**
 * Sprint 1 Deliverable Alias (Slide 9): usePusherDelta
 */
export const usePusherDelta = useSocialFeed;
