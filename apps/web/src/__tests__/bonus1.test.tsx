import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { INITIAL_POSTS } from '../data/seedEvidence';
import { clearPendingPosts, listPendingPosts } from '../lib/offlineQueue';
import { useOptimisticSocialFeed } from '../hooks/useOptimisticSocialFeed';
import type { AuthSessionUser } from '../types/auth';

const BONUS1_USER: AuthSessionUser = {
  uid: 'uid-bonus1',
  email: 'thang@uit.edu.vn',
  displayName: 'ThangBonus1',
  isDemoSession: true,
  getIdToken: vi.fn(async () => 'dev-token:uid-bonus1:ThangBonus1'),
};

describe('Bonus Homework 1 (Advanced A1) — React 19 useOptimistic & IndexedDB Offline Queue', () => {
  afterEach(async () => {
    await clearPendingPosts();
    vi.restoreAllMocks();
  });

  it('queues offline posts with Pending Sync badge and auto-flushes on window online event', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          _id: 'server-synced-001',
          authorUid: 'uid-bonus1',
          username: 'ThangBonus1',
          caption: 'Offline evidence captured during matchday outage.',
          matchTag: 'Round 6 • Vikendi',
          mediaUrl: 'https://cdn.example.com/evidence/offline-001.png',
          clientRequestId: 'offline-req-001',
          createdAt: '2026-12-16T05:00:00.000Z',
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const { result } = renderHook(() =>
      useOptimisticSocialFeed(INITIAL_POSTS, BONUS1_USER, 'http://localhost:4000'),
    );

    await act(async () => {
      await result.current.queueOfflinePost({
        clientRequestId: 'offline-req-001',
        authorUid: 'uid-bonus1',
        username: 'ThangBonus1',
        caption: 'Offline evidence captured during matchday outage.',
        matchTag: 'Round 6 • Vikendi',
        mediaUrl: 'https://cdn.example.com/evidence/offline-001.png',
        createdAt: '2026-12-16T05:00:00.000Z',
      });
    });

    expect(result.current.pendingQueueCount).toBe(1);
    expect(result.current.posts[0]?.pendingSync).toBe(true);
    expect(await listPendingPosts()).toHaveLength(1);

    // Simulate browser connectivity restoration -> auto-flush must fire!
    await act(async () => {
      window.dispatchEvent(new Event('online'));
    });

    await waitFor(() => {
      expect(result.current.pendingQueueCount).toBe(0);
    });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(result.current.posts[0]?._id).toBe('server-synced-001');
    expect(result.current.posts[0]?.pendingSync).toBe(false);
    expect(await listPendingPosts()).toHaveLength(0);
  });
});
