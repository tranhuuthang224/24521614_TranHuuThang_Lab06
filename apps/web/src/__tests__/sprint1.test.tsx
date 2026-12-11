import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { PostSchema, type Post } from '../types/post';
import { useAuth } from '../hooks/useAuth';
import { useSocialFeed, type PusherClientLike } from '../hooks/useSocialFeed';
import { INITIAL_POSTS } from '../data/seedEvidence';
import { resetDemoSessionForTests } from '../lib/firebase';
import App from '../App';

describe('Sprint 1 — Exercises 0.1 & 0.2 Verification Suite', () => {
  it('validates PostSchema runtime payloads and rejects malformed records', () => {
    const valid = PostSchema.safeParse(INITIAL_POSTS[0]);
    expect(valid.success).toBe(true);

    const invalid = PostSchema.safeParse({
      _id: '',
      authorUid: 'u1',
      username: 'analyst',
      caption: 'Bad URL test',
      mediaUrl: 'not-a-valid-url',
      createdAt: 'not-a-datetime',
    });
    expect(invalid.success).toBe(false);
  });

  it('subscribes to Firebase auth state strictly ONCE (eliminating keystroke auth storms)', () => {
    const unsubscribe = vi.fn();
    const subscribeSpy = vi.fn((cb: (u: null) => void) => {
      cb(null);
      return unsubscribe;
    });

    const { rerender, unmount } = renderHook(() => useAuth(subscribeSpy));
    rerender();
    rerender();

    expect(subscribeSpy).toHaveBeenCalledTimes(1);
    unmount();
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });

  it('deduplicates Pusher delta events by _id and cleans up listeners on unmount', () => {
    let insertedHandler: ((data: unknown) => void) | null = null;
    const unbindAll = vi.fn();
    const unsubscribe = vi.fn();
    const disconnect = vi.fn();

    const createPusher = vi.fn(
      (): PusherClientLike => ({
        subscribe: vi.fn(() => ({
          bind: vi.fn((eventName: string, handler: (data: unknown) => void) => {
            if (eventName === 'inserted') {
              insertedHandler = handler;
            }
          }),
          unbind_all: unbindAll,
        })),
        unsubscribe,
        disconnect,
      }),
    );

    const { result, unmount } = renderHook(() =>
      useSocialFeed(INITIAL_POSTS, {
        pusherKey: 'test-public-key',
        pusherCluster: 'ap1',
        createPusher,
      }),
    );

    const incomingPost: Post = {
      _id: 'post-delta-999',
      authorUid: 'uid-delta',
      username: 'LiveObserver',
      caption: 'Real-time Pusher delta packet verified.',
      mediaUrl: 'https://cdn.example.com/evidence/999.png',
      createdAt: '2026-12-11T08:00:00.000Z',
    };

    act(() => {
      insertedHandler?.(incomingPost);
      // Duplicate delivery must be ignored atomically
      insertedHandler?.(incomingPost);
      // Invalid payload must be dropped by Zod runtime boundary
      insertedHandler?.({ _id: 'broken', mediaUrl: 'invalid-url' });
    });

    expect(result.current.posts).toHaveLength(INITIAL_POSTS.length + 1);
    expect(result.current.posts[0]?._id).toBe('post-delta-999');

    unmount();
    expect(unbindAll).toHaveBeenCalledTimes(1);
    expect(unsubscribe).toHaveBeenCalledWith('posts');
    expect(disconnect).toHaveBeenCalledTimes(1);
  });

  it('renders WCAG 2.2 AA accessible StoriesStrip, PostStream buttons with aria-pressed, and AuthDialog without console errors', async () => {
    resetDemoSessionForTests();
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    render(<App />);

    // Stories strip accessible buttons with aria-pressed
    const storyButtons = screen.getAllByRole('button', { name: /Inspect incident story by/i });
    expect(storyButtons.length).toBeGreaterThanOrEqual(4);
    expect(storyButtons[0]).toHaveAttribute('aria-pressed', 'true');

    // Evidence post semantic action buttons with dynamic aria-pressed
    const likeButtons = screen.getAllByRole('button', { name: /Like evidence post by/i });
    const firstLikeButton = likeButtons[0];
    expect(firstLikeButton).toBeDefined();
    expect(firstLikeButton).toHaveAttribute('aria-pressed', 'false');
    if (firstLikeButton) fireEvent.click(firstLikeButton);
    expect(firstLikeButton).toHaveAttribute('aria-pressed', 'true');

    const verifyButtons = screen.getAllByRole('button', { name: /Verify evidence post by/i });
    const firstVerifyButton = verifyButtons[0];
    expect(firstVerifyButton).toBeDefined();
    expect(firstVerifyButton).toHaveAttribute('aria-pressed', 'false');
    if (firstVerifyButton) fireEvent.click(firstVerifyButton);
    expect(firstVerifyButton).toHaveAttribute('aria-pressed', 'true');

    // Open native <dialog> via accessible Sign In button, submit valid credentials via <form onSubmit>
    fireEvent.click(screen.getByRole('button', { name: /Open sign in dialog/i }));
    const emailInput = screen.getByLabelText(/Email Address/i);
    const passwordInput = screen.getByLabelText(/Password/i);

    fireEvent.change(emailInput, { target: { value: 'thang24521614@uit.edu.vn' } });
    fireEvent.change(passwordInput, { target: { value: 'S3T_Verified_2026' } });

    const submitButtons = screen.getAllByRole('button', { name: /^Sign In$/i });
    const dialogSubmit = submitButtons[submitButtons.length - 1];
    expect(dialogSubmit).toBeDefined();
    if (dialogSubmit) fireEvent.click(dialogSubmit);

    await waitFor(() => {
      expect(screen.getByText(/Signed in as thang24521614/i)).toBeInTheDocument();
    });

    // Zero console errors or missing React key warnings
    expect(consoleErrorSpy).not.toHaveBeenCalled();
    consoleErrorSpy.mockRestore();
  });
});
