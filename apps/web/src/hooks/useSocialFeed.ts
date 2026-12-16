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

function mergeDedupedPost(prev: Post[], incoming: Post): Post[] {
  const existingIdx = prev.findIndex(
    (p) =>
      p._id === incoming._id ||
      (Boolean(incoming.clientRequestId) &&
        p.clientRequestId === incoming.clientRequestId),
  );

  if (existingIdx !== -1) {
    const existing = prev[existingIdx];
    // Replace optimistic placeholder with server-confirmed post; ignore duplicate confirmed broadcast
    if (existing?.optimistic && !incoming.optimistic) {
      const next = [...prev];
      next[existingIdx] = { ...incoming, optimistic: false };
      return next;
    }
    return prev;
  }

  return [incoming, ...prev];
}

/**
 * Exercise 0.2, Sprint 1 & Homework 1 Code Contract (Slides 8, 9, 19 & 23):
 * Real-Time Delta Feed Sync with strict Zod runtime validation, `_id` + `clientRequestId`
 * optimistic deduplication, rollback support, and deterministic unmount teardown.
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
    setPosts((prev) => mergeDedupedPost(prev, parsed.data));
    return true;
  }, []);

  const addOptimisticPost = useCallback((optimisticPost: Post): void => {
    setPosts((prev) => mergeDedupedPost(prev, { ...optimisticPost, optimistic: true }));
  }, []);

  const rollbackOptimisticPost = useCallback((clientRequestId: string): void => {
    setPosts((prev) => prev.filter((p) => p.clientRequestId !== clientRequestId));
  }, []);

  const replacePosts = useCallback((nextPosts: Post[]): void => {
    setPosts((prev) => {
      const merged: Post[] = [];
      const seenIds = new Set<string>();
      const seenReqIds = new Set<string>();
      for (const item of [...nextPosts, ...prev]) {
        const dupId = seenIds.has(item._id);
        const dupReq = Boolean(item.clientRequestId && seenReqIds.has(item.clientRequestId));
        if (!dupId && !dupReq) {
          seenIds.add(item._id);
          if (item.clientRequestId) seenReqIds.add(item.clientRequestId);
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
      setPosts((prev) => mergeDedupedPost(prev, parsed.data));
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
    addOptimisticPost,
    rollbackOptimisticPost,
    replacePosts,
  };
}

/**
 * Sprint 1 Deliverable Alias (Slide 9): usePusherDelta
 */
export const usePusherDelta = useSocialFeed;
