import React, { useState } from 'react';
import { CheckCircle2, Clock, Heart, Share2, ShieldCheck } from 'lucide-react';
import type { PostProps } from '../types/post';
import styles from '../App.module.css';

/**
 * Sprint 1 & Homework 1 Code Contract (Slides 9, 19 & 30):
 * WCAG 2.2 AA `<article className="evidence-card">` with `<header>`, `<time dateTime>`,
 * `<img loading="lazy" alt>`, optimistic pending badge, and semantic `<button aria-pressed>` controls.
 */
export const EvidencePostCard: React.FC<PostProps> = ({
  post,
  onToggleLike,
  onToggleVerify,
  onShare,
}) => {
  const [liked, setLiked] = useState(false);
  const [verified, setVerified] = useState(false);
  const [shared, setShared] = useState(false);

  const likeTotal = (post.likeCount ?? 0) + (liked ? 1 : 0);
  const verifyTotal = (post.verifiedCount ?? 0) + (verified ? 1 : 0);

  const handleLikeClick = () => {
    const next = !liked;
    setLiked(next);
    onToggleLike?.(post._id, next);
  };

  const handleVerifyClick = () => {
    const next = !verified;
    setVerified(next);
    onToggleVerify?.(post._id, next);
  };

  const handleShareClick = () => {
    setShared(true);
    onShare?.(post);
  };

  return (
    <article
      className={`evidence-card ${styles.postCard}`}
      aria-label={`Evidence post by ${post.username}`}
      aria-busy={post.optimistic ? true : undefined}
    >
      <header className={styles.postHeader}>
        <div className={styles.postAuthorBlock}>
          <h3 className={styles.postAuthor}>{post.username}</h3>
          <div className={styles.postSubline}>
            {post.matchTag && <span className={styles.tagBadge}>{post.matchTag}</span>}
            {post.moderatorVerified && (
              <span className={styles.verifiedBadge}>
                <ShieldCheck size={14} aria-hidden="true" />
                <span>Moderator Verified</span>
              </span>
            )}
            {post.optimistic && (
              <span className={styles.pendingBadge}>
                <Clock size={14} aria-hidden="true" />
                <span>Optimistic Upload • Syncing...</span>
              </span>
            )}
            {post.pendingSync && (
              <span className={styles.pendingBadge} data-testid="pending-sync-badge">
                <Clock size={14} aria-hidden="true" />
                <span>Pending Sync</span>
              </span>
            )}
          </div>
        </div>
        <time dateTime={post.createdAt} className={styles.postTimestamp}>
          {new Date(post.createdAt).toLocaleString()}
        </time>
      </header>

      <div className={styles.postMediaFrame}>
        <img
          src={post.mediaUrl}
          alt={post.caption}
          loading="lazy"
          className={`media-preview ${styles.postMedia}`}
        />
      </div>

      <p className={styles.postCaption}>{post.caption}</p>

      <footer className={styles.postActions} aria-label="Evidence actions">
        <button
          type="button"
          className={
            liked ? `${styles.actionButton} ${styles.actionButtonActive}` : styles.actionButton
          }
          aria-pressed={liked}
          aria-label={`Like evidence post by ${post.username} (${likeTotal} likes)`}
          onClick={handleLikeClick}
          disabled={Boolean(post.optimistic)}
        >
          <Heart size={18} aria-hidden="true" />
          <span>Like ({likeTotal})</span>
        </button>

        <button
          type="button"
          className={
            verified ? `${styles.actionButton} ${styles.actionButtonVerified}` : styles.actionButton
          }
          aria-pressed={verified}
          aria-label={`Verify evidence post by ${post.username} (${verifyTotal} verifications)`}
          onClick={handleVerifyClick}
          disabled={Boolean(post.optimistic)}
        >
          <CheckCircle2 size={18} aria-hidden="true" />
          <span>
            {verified
              ? `Evidence Verified (${verifyTotal})`
              : `Verify Evidence (${verifyTotal})`}
          </span>
        </button>

        <button
          type="button"
          className={
            shared ? `${styles.actionButton} ${styles.actionButtonActive}` : styles.actionButton
          }
          aria-pressed={shared}
          aria-label={`Share evidence post by ${post.username}`}
          onClick={handleShareClick}
          disabled={Boolean(post.optimistic)}
        >
          <Share2 size={18} aria-hidden="true" />
          <span>{shared ? 'Link Copied' : 'Share'}</span>
        </button>
      </footer>
    </article>
  );
};
