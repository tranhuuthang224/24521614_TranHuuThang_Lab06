import React from 'react';
import { Activity, AlertTriangle, ShieldCheck } from 'lucide-react';
import type { Story, StoryProps } from '../types/post';
import styles from '../App.module.css';

function renderSeverityIcon(severity: Story['severity']) {
  switch (severity) {
    case 'verified':
      return <ShieldCheck size={16} aria-hidden="true" />;
    case 'urgent':
      return <AlertTriangle size={16} aria-hidden="true" />;
    case 'telemetry':
      return <Activity size={16} aria-hidden="true" />;
  }
}

/**
 * Sprint 1 Deliverable: `<StoriesStrip />`
 * High-density horizontal strip for real-time #JusticeForHimassTanVuu player incident logs.
 */
export const StoriesStrip: React.FC<StoryProps> = ({
  stories,
  activeStoryId,
  onSelectStory,
}) => {
  const activeStory = stories.find((s) => s._id === activeStoryId) ?? null;

  return (
    <section aria-labelledby="stories-strip-heading" className={styles.storiesSection}>
      <div className={styles.sectionHeader}>
        <h2 id="stories-strip-heading" className={styles.sectionTitle}>
          Live Player Incident Stories
        </h2>
        <span className={styles.pill}>{stories.length} Active Logs</span>
      </div>

      <div className={styles.storiesStrip} role="list" aria-label="Player incident logs">
        {stories.map((story) => {
          const isSelected = story._id === activeStoryId;
          return (
            <div key={story._id} role="listitem" className={styles.storyItem}>
              <button
                type="button"
                className={
                  isSelected
                    ? `${styles.storyButton} ${styles.storyButtonActive}`
                    : styles.storyButton
                }
                aria-pressed={isSelected}
                aria-label={`Inspect incident story by ${story.playerHandle}: ${story.matchPhase}`}
                onClick={() => onSelectStory(story)}
              >
                <span className={styles.storyRing} data-severity={story.severity}>
                  {renderSeverityIcon(story.severity)}
                </span>
                <span className={styles.storyHandle}>{story.playerHandle}</span>
                <span className={styles.storyPhase}>{story.matchPhase}</span>
              </button>
            </div>
          );
        })}
      </div>

      {activeStory && (
        <div className={styles.storyDetailPanel} role="region" aria-live="polite">
          <img
            src={activeStory.thumbnailUrl}
            alt={`${activeStory.playerHandle} — ${activeStory.matchPhase}`}
            className={styles.storyPreviewImage}
            loading="lazy"
          />
          <div className={styles.storyDetailCopy}>
            <div className={styles.storyDetailMeta}>
              <strong>{activeStory.playerHandle}</strong>
              <span className={styles.metaSeparator} aria-hidden="true">
                •
              </span>
              <span>{activeStory.matchPhase}</span>
              <span className={styles.metaSeparator} aria-hidden="true">
                •
              </span>
              <time dateTime={activeStory.timestamp}>
                {new Date(activeStory.timestamp).toLocaleString()}
              </time>
            </div>
            <p className={styles.storySummary}>{activeStory.summary}</p>
          </div>
        </div>
      )}
    </section>
  );
};
