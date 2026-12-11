import React, { useMemo, useState } from 'react';
import type { Post } from '../types/post';
import { EvidencePostCard } from './EvidencePostCard';
import styles from '../App.module.css';

export interface PostStreamProps {
  posts: Post[];
  onSharePost?: (post: Post) => void;
}

/**
 * Sprint 1 Deliverable: `<PostStream />`
 * Renders typed evidence cards with stable `key={post._id}` and synchronous derived filtering.
 */
export const PostStream: React.FC<PostStreamProps> = ({ posts, onSharePost }) => {
  const [filter, setFilter] = useState<'all' | 'verified'>('all');

  const visiblePosts = useMemo(() => {
    if (filter === 'verified') {
      return posts.filter((post) => Boolean(post.moderatorVerified));
    }
    return posts;
  }, [posts, filter]);

  return (
    <section aria-labelledby="post-stream-heading" className={styles.streamSection}>
      <div className={styles.sectionHeader}>
        <h2 id="post-stream-heading" className={styles.sectionTitle}>
          Community Evidence Stream
        </h2>

        <div className={styles.filterGroup} role="group" aria-label="Filter evidence posts">
          <button
            type="button"
            className={filter === 'all' ? styles.filterButtonActive : styles.filterButton}
            aria-pressed={filter === 'all'}
            onClick={() => setFilter('all')}
          >
            All ({posts.length})
          </button>
          <button
            type="button"
            className={filter === 'verified' ? styles.filterButtonActive : styles.filterButton}
            aria-pressed={filter === 'verified'}
            onClick={() => setFilter('verified')}
          >
            Verified Only
          </button>
        </div>
      </div>

      {visiblePosts.length === 0 ? (
        <p className={styles.emptyState}>
          No evidence dossiers match the selected filter yet.
        </p>
      ) : (
        <div className={styles.postList}>
          {visiblePosts.map((post) => (
            <EvidencePostCard key={post._id} post={post} onShare={onSharePost} />
          ))}
        </div>
      )}
    </section>
  );
};
