import React, { useEffect, useId, useRef, useState } from 'react';
import { ShieldCheck, UploadCloud } from 'lucide-react';
import { auth } from '../lib/firebase';
import { EvidenceSubmissionSchema, PostSchema, type Post } from '../types/post';
import type { AuthSessionUser } from '../types/auth';
import styles from '../App.module.css';

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

export interface MediaUploadProps {
  user: AuthSessionUser | null;
  apiBaseUrl?: string;
  onRequireAuth: () => void;
  onPostPublished: (post: Post) => void;
}

interface SignResponse {
  uploadUrl: string;
  publicUrl: string;
  expiresIn: number;
}

/**
 * Sprint 2 Code Contract (Part A — Slides 12 & 24):
 * Reactive Direct Media Upload component using native Web APIs (`File`, `Blob`, `fetch`, `AbortController`).
 * - Zero Node.js `'form-data'` imports
 * - Zero cloud storage secrets in client bundle
 * - Two-tier client verification (MIME + 5MB) before requesting presigned URL
 * - Animated progress bar with accessible `role="progressbar"`
 * - Explicit `res.ok` checks across every network hop
 */
export const MediaUpload: React.FC<MediaUploadProps> = ({
  user,
  apiBaseUrl = import.meta.env.VITE_API_BASE_URL ?? '',
  onRequireAuth,
  onPostPublished,
}) => {
  const fileInputId = useId();
  const captionId = useId();
  const tagId = useId();

  const abortControllerRef = useRef<AbortController | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [caption, setCaption] = useState('');
  const [matchTag, setMatchTag] = useState('Round 4 • Erangel');
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState<number>(0);
  const [stageLabel, setStageLabel] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMessage(null);
    setStatusMessage(null);
    const file = event.target.files?.[0] ?? null;
    if (!file) {
      setSelectedFile(null);
      return;
    }

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      setSelectedFile(null);
      setErrorMessage('Invalid format: only JPEG, PNG, and WebP evidence images are allowed.');
      return;
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      setSelectedFile(null);
      setErrorMessage('File exceeds 5MB limit.');
      return;
    }

    setSelectedFile(file);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    const activeUser = user ?? auth.currentUser;
    if (!activeUser) {
      onRequireAuth();
      return;
    }

    const parsedForm = EvidenceSubmissionSchema.safeParse({ caption, matchTag });
    if (!parsedForm.success) {
      setErrorMessage(parsedForm.error.issues[0]?.message ?? 'Invalid evidence details.');
      return;
    }

    if (!selectedFile) {
      setErrorMessage('Please choose a JPEG, PNG, or WebP evidence image first.');
      return;
    }

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const base = apiBaseUrl.replace(/\/$/, '');

    setUploading(true);
    setProgress(15);
    setStageLabel('Requesting short-lived presigned upload URL...');

    try {
      const idToken = await activeUser.getIdToken();

      // Step 1: Request short-lived presigned PUT URL from Express 5
      const signRes = await fetch(`${base}/api/v2/media/sign`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          mimeType: selectedFile.type,
          size: selectedFile.size,
        }),
        signal: controller.signal,
      });

      if (!signRes.ok) {
        const errBody = (await signRes.json().catch(() => null)) as { error?: string } | null;
        throw new Error(
          errBody?.error ?? `Signing request failed with HTTP ${signRes.status}.`,
        );
      }

      const { uploadUrl, publicUrl } = (await signRes.json()) as SignResponse;
      if (!uploadUrl || !publicUrl) {
        throw new Error('Server returned an incomplete presigned upload payload.');
      }

      setProgress(50);
      setStageLabel('Uploading binary stream directly to object storage...');

      // Step 2: Direct PUT binary payload bypassing application RAM / GridFS
      const putRes = await fetch(uploadUrl, {
        method: 'PUT',
        headers: {
          'Content-Type': selectedFile.type,
        },
        body: selectedFile,
        signal: controller.signal,
      });

      if (!putRes.ok) {
        throw new Error(`Direct object storage upload failed with HTTP ${putRes.status}.`);
      }

      setProgress(85);
      setStageLabel('Committing verified CDN pointer to MongoDB...');

      // Step 3: Commit lightweight JSON metadata & immutable CDN URL to Express 5
      const postRes = await fetch(`${base}/api/v2/posts`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          caption: parsedForm.data.caption,
          matchTag: parsedForm.data.matchTag,
          mediaUrl: publicUrl,
        }),
        signal: controller.signal,
      });

      if (!postRes.ok) {
        const errBody = (await postRes.json().catch(() => null)) as { error?: string } | null;
        throw new Error(
          errBody?.error ?? `Failed to save post metadata (HTTP ${postRes.status}).`,
        );
      }

      const rawPost: unknown = await postRes.json();
      const validatedPost = PostSchema.safeParse(rawPost);
      if (!validatedPost.success) {
        throw new Error('Server returned a malformed post document.');
      }

      setProgress(100);
      setStageLabel('Upload verified and published.');
      onPostPublished(validatedPost.data);
      setCaption('');
      setSelectedFile(null);
      setStatusMessage('Evidence uploaded directly to signed storage and published to feed.');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setErrorMessage('Upload cancelled.');
      } else {
        setErrorMessage(err instanceof Error ? err.message : 'Unexpected upload error.');
      }
      setProgress(0);
      setStageLabel('');
    } finally {
      setUploading(false);
    }
  };

  return (
    <section aria-labelledby="signed-upload-heading" className={styles.card}>
      <div className={styles.sectionHeader}>
        <h2 id="signed-upload-heading" className={styles.sectionTitle}>
          Signed Direct Media Upload Pipeline
        </h2>
        <span className={styles.pill}>
          <ShieldCheck size={14} aria-hidden="true" /> Zero GridFS • Presigned PUT (≤ 5MB)
        </span>
      </div>

      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        <div className={styles.fieldRow}>
          <div className={styles.field}>
            <label htmlFor={tagId} className={styles.label}>
              Match / Incident Tag
            </label>
            <input
              id={tagId}
              name="matchTag"
              type="text"
              className={styles.input}
              value={matchTag}
              onChange={(e) => setMatchTag(e.target.value)}
              disabled={uploading}
              required
            />
          </div>

          <div className={styles.field}>
            <label htmlFor={fileInputId} className={styles.label}>
              Upload Verified Evidence (JPEG, PNG, WebP ≤ 5MB)
            </label>
            <input
              id={fileInputId}
              name="mediaFile"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className={styles.fileInput}
              onChange={handleFileChange}
              disabled={uploading}
            />
          </div>
        </div>

        <div className={styles.field}>
          <label htmlFor={captionId} className={styles.label}>
            Forensic Evidence Caption
          </label>
          <textarea
            id={captionId}
            name="caption"
            rows={3}
            className={styles.textarea}
            placeholder="Describe verified match frame, recoil vector delta, or packet timestamp..."
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            disabled={uploading}
            required
          />
        </div>

        {selectedFile && (
          <p className={styles.fileMeta}>
            Ready for signed upload: <strong>{selectedFile.name}</strong> (
            {(selectedFile.size / 1024).toFixed(1)} KB • {selectedFile.type})
          </p>
        )}

        {(uploading || progress > 0) && (
          <div className={styles.progressWrapper}>
            <div className={styles.progressHeader}>
              <span>{stageLabel}</span>
              <span>{progress}%</span>
            </div>
            <div
              className={styles.progressTrack}
              role="progressbar"
              aria-label="Direct media upload progress"
              aria-valuenow={progress}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div className={styles.progressFill} style={{ width: `${progress}%` }} />
            </div>
          </div>
        )}

        {errorMessage && (
          <p role="alert" className={styles.errorAlert}>
            {errorMessage}
          </p>
        )}

        {statusMessage && (
          <p role="status" className={styles.statusBanner}>
            {statusMessage}
          </p>
        )}

        <div className={styles.formFooter}>
          <p className={styles.helperText}>
            {user
              ? `Signed in as ${user.displayName} (Bearer token armed)`
              : 'Sign in required to obtain a short-lived signed upload URL.'}
          </p>
          <button type="submit" className={styles.primaryButton} disabled={uploading}>
            <UploadCloud size={18} aria-hidden="true" />
            <span>{uploading ? 'Uploading...' : 'Upload Verified Evidence'}</span>
          </button>
        </div>
      </form>
    </section>
  );
};
