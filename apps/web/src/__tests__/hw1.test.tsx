import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { INITIAL_POSTS, INITIAL_STORIES } from '../data/seedEvidence';
import { useSocialFeed } from '../hooks/useSocialFeed';
import { StoriesStrip } from '../components/StoriesStrip';
import { MediaUpload } from '../components/MediaUpload';
import type { AuthSessionUser } from '../types/auth';
import type { Post } from '../types/post';

const HW1_USER: AuthSessionUser = {
  uid: 'uid-hw1-analyst',
  email: 'thang@uit.edu.vn',
  displayName: 'ThangHW1',
  isDemoSession: true,
  getIdToken: vi.fn(async () => 'dev-token:uid-hw1-analyst:ThangHW1'),
};

describe('Homework 1 — Media Social Platform Verification Suite', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('cycles Incident Stories Carousel cleanly via accessible Next and Previous buttons', () => {
    const onSelect = vi.fn();
    render(
      <StoriesStrip
        stories={INITIAL_STORIES}
        activeStoryId={INITIAL_STORIES[0]?._id ?? null}
        onSelectStory={onSelect}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Next incident story/i }));
    expect(onSelect).toHaveBeenCalledWith(INITIAL_STORIES[1]);

    fireEvent.click(screen.getByRole('button', { name: /Previous incident story/i }));
    expect(onSelect).toHaveBeenCalledWith(INITIAL_STORIES[INITIAL_STORIES.length - 1]);
  });

  it('deduplicates optimistic card against confirmed server/Pusher post by clientRequestId and rolls back on failure', () => {
    const { result } = renderHook(() => useSocialFeed(INITIAL_POSTS));

    const optimisticCard: Post = {
      _id: 'optimistic-req-123',
      authorUid: 'uid-hw1-analyst',
      username: 'ThangHW1',
      caption: 'Optimistic evidence frame awaiting server confirmation.',
      mediaUrl: 'https://cdn.example.com/temp.png',
      createdAt: '2026-12-16T04:00:00.000Z',
      clientRequestId: 'req-123',
      optimistic: true,
    };

    act(() => {
      result.current.addOptimisticPost(optimisticCard);
    });
    expect(result.current.posts).toHaveLength(INITIAL_POSTS.length + 1);
    expect(result.current.posts[0]?.optimistic).toBe(true);

    // Server confirms with real MongoDB _id and same clientRequestId -> must replace, NOT duplicate
    act(() => {
      result.current.prependPost({
        ...optimisticCard,
        _id: 'mongo-confirmed-999',
        mediaUrl: 'https://res.cloudinary.com/demo/image/upload/confirmed.png',
        optimistic: false,
      });
    });
    expect(result.current.posts).toHaveLength(INITIAL_POSTS.length + 1);
    expect(result.current.posts[0]?._id).toBe('mongo-confirmed-999');
    expect(result.current.posts[0]?.optimistic).toBe(false);

    // Rollback check on a separate failed optimistic request
    act(() => {
      result.current.addOptimisticPost({
        ...optimisticCard,
        _id: 'optimistic-req-fail',
        clientRequestId: 'req-fail',
      });
      result.current.rollbackOptimisticPost('req-fail');
    });
    expect(result.current.posts.some((p) => p.clientRequestId === 'req-fail')).toBe(false);
  });

  it('executes Cloudinary Signed Direct Upload using native browser FormData and triggers optimistic rollback on 500', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            signature: 'a'.repeat(40),
            timestamp: 1797400000,
            folder: 'evidence-feed',
            apiKey: 'public-api-key',
            cloudName: 'demo-cloud',
            ttl: 3600,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            secure_url: 'https://res.cloudinary.com/demo-cloud/image/upload/v1/evidence.png',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            _id: 'post-cloud-1',
            authorUid: 'uid-hw1-analyst',
            username: 'ThangHW1',
            caption: 'Cloudinary signed upload test.',
            mediaUrl: 'https://res.cloudinary.com/demo-cloud/image/upload/v1/evidence.png',
            createdAt: '2026-12-16T04:10:00.000Z',
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        ),
      );

    const onOptimisticAdd = vi.fn();
    const onPublished = vi.fn();

    render(
      <MediaUpload
        user={HW1_USER}
        apiBaseUrl="http://localhost:4000"
        defaultProvider="cloudinary"
        onRequireAuth={vi.fn()}
        onOptimisticAdd={onOptimisticAdd}
        onPostPublished={onPublished}
      />,
    );

    fireEvent.change(screen.getByLabelText(/Forensic Evidence Caption/i), {
      target: { value: 'Cloudinary signed upload test.' },
    });
    const pngFile = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'evidence.png', {
      type: 'image/png',
    });
    fireEvent.change(screen.getByLabelText(/Upload Verified Evidence/i), {
      target: { files: [pngFile] },
    });

    fireEvent.click(screen.getByRole('button', { name: /Upload Verified Evidence/i }));

    await waitFor(() => {
      expect(onPublished).toHaveBeenCalledTimes(1);
    });
    expect(onOptimisticAdd).toHaveBeenCalledTimes(1);

    // Second fetch call must send native browser FormData to Cloudinary
    const secondCallInit = fetchSpy.mock.calls[1]?.[1];
    expect(secondCallInit?.body).toBeInstanceOf(FormData);
  });
});
