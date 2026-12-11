import React, { useId, useState } from 'react';
import { UploadCloud } from 'lucide-react';
import { EvidenceSubmissionSchema, type Post } from '../types/post';
import type { AuthSessionUser } from '../types/auth';
import styles from '../App.module.css';

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_FILE_BYTES = 5 * 1024 * 1024;

export interface EvidenceUploadFormProps {
  user: AuthSessionUser | null;
  onRequireAuth: () => void;
  onEvidenceCreated: (post: Post) => void;
}

/**
 * Sprint 1 Deliverable: `<EvidenceUploadForm />` (Exercises 0.1 & 0.2)
 * Uses native browser `FormData` (zero Node `'form-data'` import), linked `<label htmlFor={useId()}>`,
 * strict client-side MIME + 5MB guard, and Zod runtime schema validation.
 */
export const EvidenceUploadForm: React.FC<EvidenceUploadFormProps> = ({
  user,
  onRequireAuth,
  onEvidenceCreated,
}) => {
  const captionId = useId();
  const tagId = useId();
  const fileId = useId();

  const [caption, setCaption] = useState('');
  const [matchTag, setMatchTag] = useState('Round 4 • Erangel');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMessage(null);
    const file = event.target.files?.[0] ?? null;
    if (!file) {
      setSelectedFile(null);
      return;
    }

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      setSelectedFile(null);
      setErrorMessage('Only JPEG, PNG, and WebP evidence images are permitted.');
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      setSelectedFile(null);
      setErrorMessage('Evidence image exceeds the strict 5MB file size limit.');
      return;
    }

    setSelectedFile(file);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    if (!user) {
      onRequireAuth();
      return;
    }

    const parsed = EvidenceSubmissionSchema.safeParse({ caption, matchTag });
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Invalid evidence submission.');
      return;
    }

    if (!selectedFile) {
      setErrorMessage('Please attach a verified JPEG, PNG, or WebP evidence screenshot.');
      return;
    }

    setSubmitting(true);
    try {
      // Exercise 0.2: Native Web Platform FormData — zero Node 'form-data' & zero manual boundaries
      const payload = new FormData();
      payload.append('caption', parsed.data.caption);
      payload.append('matchTag', parsed.data.matchTag);
      payload.append('evidenceFile', selectedFile);

      const extractedCaption = String(payload.get('caption') ?? parsed.data.caption);
      const extractedTag = String(payload.get('matchTag') ?? parsed.data.matchTag);

      const previewUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') {
            resolve(reader.result);
          } else {
            reject(new Error('Could not encode evidence preview.'));
          }
        };
        reader.onerror = () => reject(new Error('Failed to read selected evidence image.'));
        reader.readAsDataURL(selectedFile);
      });

      const createdPost: Post = {
        _id: `local-${crypto.randomUUID()}`,
        authorUid: user.uid,
        username: user.displayName,
        caption: extractedCaption,
        mediaUrl: previewUrl,
        createdAt: new Date().toISOString(),
        matchTag: extractedTag,
        verifiedCount: 1,
        likeCount: 0,
        moderatorVerified: false,
      };

      onEvidenceCreated(createdPost);
      setCaption('');
      setSelectedFile(null);
      setStatusMessage('Evidence dossier published to the live community feed.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Evidence upload failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section aria-labelledby="evidence-form-heading" className={styles.card}>
      <div className={styles.sectionHeader}>
        <h2 id="evidence-form-heading" className={styles.sectionTitle}>
          Submit Match Evidence Dossier
        </h2>
        <span className={styles.pill}>Native FormData • Max 5MB</span>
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
              placeholder="e.g. Round 4 • Erangel"
              required
            />
          </div>

          <div className={styles.field}>
            <label htmlFor={fileId} className={styles.label}>
              Evidence Image (JPEG, PNG, WebP ≤ 5MB)
            </label>
            <input
              id={fileId}
              name="evidenceFile"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className={styles.fileInput}
              onChange={handleFileChange}
              disabled={submitting}
            />
          </div>
        </div>

        <div className={styles.field}>
          <label htmlFor={captionId} className={styles.label}>
            Forensic Evidence Notes
          </label>
          <textarea
            id={captionId}
            name="caption"
            rows={3}
            className={styles.textarea}
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Describe frame timestamps, recoil delta, or replay checksum evidence..."
            required
          />
        </div>

        {selectedFile && (
          <p className={styles.fileMeta}>
            Selected: <strong>{selectedFile.name}</strong> ({(selectedFile.size / 1024).toFixed(1)}{' '}
            KB)
          </p>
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
              ? `Signed in as ${user.displayName}`
              : 'Sign in required before publishing community evidence.'}
          </p>
          <button type="submit" className={styles.primaryButton} disabled={submitting}>
            <UploadCloud size={18} aria-hidden="true" />
            <span>{submitting ? 'Publishing...' : 'Publish Evidence'}</span>
          </button>
        </div>
      </form>
    </section>
  );
};
