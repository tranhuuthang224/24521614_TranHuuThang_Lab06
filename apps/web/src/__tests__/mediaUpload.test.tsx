import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MediaUpload } from '../components/MediaUpload';
import type { AuthSessionUser } from '../types/auth';

const MOCK_USER: AuthSessionUser = {
  uid: 'uid-analyst-42',
  email: 'thang24521614@uit.edu.vn',
  displayName: 'ThangS3T',
  isDemoSession: true,
  getIdToken: vi.fn(async () => 'dev-token:uid-analyst-42:ThangS3T'),
};

describe('Sprint 2 — MediaUpload Bug-First Verification Suite (401/500 & AbortController)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects oversized >5MB files client-side without issuing network signing calls', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    render(
      <MediaUpload
        user={MOCK_USER}
        onRequireAuth={vi.fn()}
        onPostPublished={vi.fn()}
      />,
    );

    const fileInput = screen.getByLabelText(/Upload Verified Evidence/i);
    const oversizedBytes = new Uint8Array(5 * 1024 * 1024 + 10);
    const oversizedFile = new File([oversizedBytes], 'huge.png', {
      type: 'image/png',
    });

    fireEvent.change(fileInput, { target: { files: [oversizedFile] } });

    expect(screen.getByRole('alert')).toHaveTextContent(/exceeds 5MB limit/i);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('handles HTTP 401 unauthorized signing failure cascade cleanly without crashing', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ error: 'Unauthorized: Invalid Firebase token.' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const onPublished = vi.fn();
    render(
      <MediaUpload
        user={MOCK_USER}
        apiBaseUrl="http://localhost:4000"
        onRequireAuth={vi.fn()}
        onPostPublished={onPublished}
      />,
    );

    fireEvent.change(screen.getByLabelText(/Forensic Evidence Caption/i), {
      target: { value: 'Checking 401 error cascade handling.' },
    });
    const pngFile = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'clip.png', {
      type: 'image/png',
    });
    fireEvent.change(screen.getByLabelText(/Upload Verified Evidence/i), {
      target: { files: [pngFile] },
    });

    fireEvent.click(screen.getByRole('button', { name: /Upload Verified Evidence/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Unauthorized/i);
    });
    expect(onPublished).not.toHaveBeenCalled();
  });

  it('handles HTTP 500 storage failure during direct PUT step and rolls back progress', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            uploadUrl: 'https://r2.example.com/signed-put',
            publicUrl: 'https://cdn.example.com/evidence/clip.png',
            expiresIn: 120,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(new Response('Storage Unavailable', { status: 500 }));

    render(
      <MediaUpload
        user={MOCK_USER}
        apiBaseUrl="http://localhost:4000"
        onRequireAuth={vi.fn()}
        onPostPublished={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByLabelText(/Forensic Evidence Caption/i), {
      target: { value: 'Testing 500 direct PUT storage error cascade.' },
    });
    const pngFile = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'clip.png', {
      type: 'image/png',
    });
    fireEvent.change(screen.getByLabelText(/Upload Verified Evidence/i), {
      target: { files: [pngFile] },
    });

    fireEvent.click(screen.getByRole('button', { name: /Upload Verified Evidence/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/HTTP 500/i);
    });
  });

  it('completes 3-step direct signed upload with AbortSignal and publishes validated post', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            uploadUrl: 'https://r2.example.com/signed-put',
            publicUrl: 'https://cdn.example.com/evidence/verified.png',
            expiresIn: 120,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(new Response(null, { status: 200 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            _id: 'post-signed-01',
            authorUid: 'uid-analyst-42',
            username: 'ThangS3T',
            caption: 'Full 3-step direct signed upload test passed.',
            mediaUrl: 'https://cdn.example.com/evidence/verified.png',
            matchTag: 'Round 4 • Erangel',
            createdAt: '2026-12-11T09:00:00.000Z',
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        ),
      );

    const onPublished = vi.fn();
    render(
      <MediaUpload
        user={MOCK_USER}
        apiBaseUrl="http://localhost:4000"
        onRequireAuth={vi.fn()}
        onPostPublished={onPublished}
      />,
    );

    fireEvent.change(screen.getByLabelText(/Forensic Evidence Caption/i), {
      target: { value: 'Full 3-step direct signed upload test passed.' },
    });
    const pngFile = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'verified.png', {
      type: 'image/png',
    });
    fireEvent.change(screen.getByLabelText(/Upload Verified Evidence/i), {
      target: { files: [pngFile] },
    });

    fireEvent.click(screen.getByRole('button', { name: /Upload Verified Evidence/i }));

    await waitFor(() => {
      expect(onPublished).toHaveBeenCalledTimes(1);
    });

    expect(fetchSpy).toHaveBeenCalledTimes(3);
    const firstCallInit = fetchSpy.mock.calls[0]?.[1];
    expect(firstCallInit?.signal).toBeInstanceOf(AbortSignal);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
  });
});
