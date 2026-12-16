import { startTransition, useCallback, useEffect, useOptimistic, useState } from 'react';
import {
  enqueuePendingPost,
  listPendingPosts,
  removePendingPost,
  type OfflineQueuedPost,
} from '../lib/offlineQueue';
import { PostSchema, type Post } from '../types/post';
import { useSocialFeed, type UseSocialFeedOptions } from './useSocialFeed';
import type { AuthSessionUser } from '../types/auth';

type OptimisticAction =
  | { type: 'add'; post: Post }
  | { type: 'remove'; clientRequestId: string };

function queuedToPost(item: OfflineQueuedPost): Post {
  return {
    _id: `offline-${item.clientRequestId}`,
    authorUid: item.authorUid,
    username: item.username,
    caption: item.caption,
    matchTag: item.matchTag,
    mediaUrl: item.mediaUrl,
    createdAt: item.createdAt,
    clientRequestId: item.clientRequestId,
    verifiedCount: 0,
    likeCount: 0,
    moderatorVerified: false,
    optimistic: false,
    pendingSync: true,
  };
}

/**
 * Bonus Homework 1 (Advanced A1 — Slide 36):
 * Combines React 19 `useOptimistic` + `clientRequestId` deduplication with an IndexedDB
 * Offline Queue that flags failed network cards with a 'Pending Sync' badge and auto-flushes
 * on `window` `'online'` events.
 */
export function useOptimisticSocialFeed(
  initialPosts: Post[],
  user: AuthSessionUser | null,
  apiBaseUrl: string = import.meta.env.VITE_API_BASE_URL ?? '',
  options: UseSocialFeedOptions = {},
) {
  const baseFeed = useSocialFeed(initialPosts, options);
  const [queuedItems, setQueuedItems] = useState<OfflineQueuedPost[]>([]);
  const [flushing, setFlushing] = useState(false);

  const combinedPosts: Post[] = [
    ...queuedItems
      .filter(
        (q) =>
          !baseFeed.posts.some(
            (p) => p.clientRequestId === q.clientRequestId || p._id === `offline-${q.clientRequestId}`,
          ),
      )
      .map(queuedToPost),
    ...baseFeed.posts,
  ];

  const [optimisticPosts, applyOptimistic] = useOptimistic<Post[], OptimisticAction>(
    combinedPosts,
    (state, action) => {
      if (action.type === 'remove') {
        return state.filter((p) => p.clientRequestId !== action.clientRequestId);
      }
      if (
        state.some(
          (p) =>
            p._id === action.post._id ||
            (Boolean(action.post.clientRequestId) &&
              p.clientRequestId === action.post.clientRequestId),
        )
      ) {
        return state;
      }
      return [{ ...action.post, optimistic: true }, ...state];
    },
  );

  const addTransientOptimistic = useCallback(
    (post: Post) => {
      startTransition(() => {
        applyOptimistic({ type: 'add', post });
      });
      baseFeed.addOptimisticPost(post);
    },
    [applyOptimistic, baseFeed],
  );

  const queueOfflinePost = useCallback(async (item: OfflineQueuedPost): Promise<void> => {
    await enqueuePendingPost(item);
    setQueuedItems((prev) =>
      prev.some((q) => q.clientRequestId === item.clientRequestId)
        ? prev
        : [item, ...prev],
    );
  }, []);

  const flushOfflineQueue = useCallback(async (): Promise<number> => {
    const items = await listPendingPosts();
    if (items.length === 0) {
      setQueuedItems([]);
      return 0;
    }

    setFlushing(true);
    let syncedCount = 0;
    const base = apiBaseUrl.replace(/\/$/, '');

    try {
      const idToken = user
        ? await user.getIdToken()
        : `dev-token:${items[0]?.authorUid ?? 'offline'}:${items[0]?.username ?? 'analyst'}`;

      for (const item of items) {
        try {
          const res = await fetch(`${base}/api/v2/posts`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({
              caption: item.caption,
              matchTag: item.matchTag,
              mediaUrl: item.mediaUrl,
              clientRequestId: item.clientRequestId,
            }),
          });

          if (!res.ok) continue;

          const parsed = PostSchema.safeParse(await res.json());
          if (parsed.success) {
            await removePendingPost(item.clientRequestId);
            setQueuedItems((prev) =>
              prev.filter((q) => q.clientRequestId !== item.clientRequestId),
            );
            baseFeed.prependPost({
              ...parsed.data,
              clientRequestId: item.clientRequestId,
              pendingSync: false,
              optimistic: false,
            });
            syncedCount += 1;
          }
        } catch {
          // Remain queued in IndexedDB until connectivity resumes
        }
      }
    } finally {
      setFlushing(false);
    }

    return syncedCount;
  }, [apiBaseUrl, baseFeed, user]);

  // Hydrate persisted IndexedDB offline queue on mount
  useEffect(() => {
    let active = true;
    void listPendingPosts()
      .then((items) => {
        if (active && items.length > 0) {
          setQueuedItems(items);
        }
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, []);

  // Auto-flush IndexedDB offline queue whenever the browser regains connectivity
  useEffect(() => {
    const handleOnline = () => {
      void flushOfflineQueue();
    };

    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('online', handleOnline);
    };
  }, [flushOfflineQueue]);

  return {
    posts: optimisticPosts,
    pendingQueueCount: queuedItems.length,
    flushing,
    prependPost: baseFeed.prependPost,
    addOptimisticPost: addTransientOptimistic,
    rollbackOptimisticPost: baseFeed.rollbackOptimisticPost,
    replacePosts: baseFeed.replacePosts,
    queueOfflinePost,
    flushOfflineQueue,
  };
}
