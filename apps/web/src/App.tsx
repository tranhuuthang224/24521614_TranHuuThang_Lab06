import React, { useEffect, useState } from 'react';
import { Activity, Flame, Lock, LogIn, LogOut, ShieldAlert } from 'lucide-react';
import { INITIAL_POSTS, INITIAL_STORIES } from './data/seedEvidence';
import { useAuth } from './hooks/useAuth';
import { useOptimisticSocialFeed } from './hooks/useOptimisticSocialFeed';
import { StoriesStrip } from './components/StoriesStrip';
import { MediaUpload } from './components/MediaUpload';
import { PostStream } from './components/PostStream';
import { AuthDialog } from './components/AuthDialog';
import { ManDanTracker } from './components/ManDanTracker';
import { AiAuditStreamPanel } from './components/AiAuditStreamPanel';
import {
  isSentryConfigured,
  subscribeWebVitals,
  type WebVitalReading,
} from './lib/observability';
import { PostSchema, type Post, type Story } from './types/post';
import styles from './App.module.css';

type ActiveHubView = 'evidence' | 'mandan' | 'hardening';

export const App: React.FC = () => {
  const { user, signIn, register, signOut } = useAuth();
  const {
    posts,
    pendingQueueCount,
    flushing,
    prependPost,
    addOptimisticPost,
    rollbackOptimisticPost,
    replacePosts,
    queueOfflinePost,
    flushOfflineQueue,
  } = useOptimisticSocialFeed(INITIAL_POSTS, user);
  const [activeView, setActiveView] = useState<ActiveHubView>('evidence');
  const [activeStoryId, setActiveStoryId] = useState<string | null>(
    INITIAL_STORIES[0]?._id ?? null,
  );
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [vitals, setVitals] = useState<WebVitalReading[]>([]);

  useEffect(() => {
    return subscribeWebVitals(setVitals);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const apiBase = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');

    void (async () => {
      try {
        const res = await fetch(`${apiBase}/api/v2/posts`, {
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data: unknown = await res.json();
        if (!Array.isArray(data)) return;
        const validPosts: Post[] = [];
        for (const item of data) {
          const parsed = PostSchema.safeParse(item);
          if (parsed.success) {
            validPosts.push(parsed.data);
          }
        }
        if (validPosts.length > 0) {
          replacePosts(validPosts);
        }
      } catch {
        // Offline / standalone frontend mode keeps INITIAL_POSTS intact
      }
    })();

    return () => {
      controller.abort();
    };
  }, [replacePosts]);

  const handleSelectStory = (story: Story) => {
    setActiveStoryId((prev) => (prev === story._id ? null : story._id));
  };

  const handleSharePost = (post: Post) => {
    const shareText = `#JusticeForHimassTanVuu — Evidence dossier by ${post.username}`;
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(shareText).catch(() => undefined);
    }
    setToastMessage(`Copied share reference for ${post.username}'s dossier.`);
  };

  return (
    <div className={styles.pageShell}>
      <header className={styles.topBar}>
        <div className={styles.topBarInner}>
          <div className={styles.brandBlock}>
            <ShieldAlert size={24} className={styles.brandIcon} aria-hidden="true" />
            <div>
              <h1 className={styles.brandTitle}>#JusticeForHimassTanVuu</h1>
              <p className={styles.brandSubtitle}>
                UIT-S3T Lab 6 • Signed Evidence Feed &amp; Man Dan FC Crisis Hub
              </p>
            </div>
          </div>

          <div className={styles.authControls}>
            {user ? (
              <>
                <span className={styles.userBadge}>
                  Analyst: <strong>{user.displayName}</strong>
                </span>
                <button
                  type="button"
                  className={styles.secondaryButton}
                  onClick={() => void signOut()}
                  aria-label="Sign out of Evidence Hub"
                >
                  <LogOut size={16} aria-hidden="true" />
                  <span>Sign Out</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                className={styles.primaryButton}
                onClick={() => setAuthDialogOpen(true)}
                aria-label="Open sign in dialog"
              >
                <LogIn size={16} aria-hidden="true" />
                <span>Sign In</span>
              </button>
            )}
          </div>
        </div>

        <nav className={styles.hubNav} aria-label="Lab 6 Platform Modules">
          <div className={styles.hubNavInner} role="tablist" aria-label="Workspace views">
            <button
              type="button"
              role="tab"
              aria-selected={activeView === 'evidence'}
              className={
                activeView === 'evidence' ? styles.hubTabActive : styles.hubTabButton
              }
              onClick={() => setActiveView('evidence')}
            >
              <ShieldAlert size={16} aria-hidden="true" />
              <span>Evidence Social Hub (HW1)</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeView === 'mandan'}
              className={
                activeView === 'mandan' ? styles.hubTabActive : styles.hubTabButton
              }
              onClick={() => setActiveView('mandan')}
            >
              <Flame size={16} aria-hidden="true" />
              <span>Man Dan FC Streak Tracker (HW3)</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeView === 'hardening'}
              className={
                activeView === 'hardening' ? styles.hubTabActive : styles.hubTabButton
              }
              onClick={() => setActiveView('hardening')}
            >
              <Lock size={16} aria-hidden="true" />
              <span>Hardening &amp; AI Stream (Bonus A4)</span>
            </button>
          </div>
        </nav>
      </header>

      <main className={styles.mainContent}>
        {toastMessage && (
          <div role="status" className={styles.toastBar}>
            <span>{toastMessage}</span>
            <button
              type="button"
              className={styles.textButton}
              onClick={() => setToastMessage(null)}
            >
              Dismiss
            </button>
          </div>
        )}

        {pendingQueueCount > 0 && (
          <div role="status" className={styles.toastBar} data-testid="offline-queue-banner">
            <span>
              IndexedDB Offline Queue: {pendingQueueCount} item(s) marked{' '}
              <strong>Pending Sync</strong>.
            </span>
            <button
              type="button"
              className={styles.secondaryButton}
              disabled={flushing}
              onClick={() => void flushOfflineQueue()}
            >
              {flushing ? 'Syncing...' : 'Sync Now'}
            </button>
          </div>
        )}

        {activeView === 'evidence' ? (
          <>
            <StoriesStrip
              stories={INITIAL_STORIES}
              activeStoryId={activeStoryId}
              onSelectStory={handleSelectStory}
            />

            <MediaUpload
              user={user}
              onRequireAuth={() => setAuthDialogOpen(true)}
              onOptimisticAdd={addOptimisticPost}
              onOptimisticRollback={rollbackOptimisticPost}
              onQueueOffline={queueOfflinePost}
              onPostPublished={(created) => {
                prependPost(created);
              }}
            />

            <PostStream posts={posts} onSharePost={handleSharePost} />
          </>
        ) : activeView === 'mandan' ? (
          <ManDanTracker
            user={user}
            onRequireAuth={() => setAuthDialogOpen(true)}
          />
        ) : (
          <AiAuditStreamPanel />
        )}
      </main>

      <footer className={styles.telemetryFooter} aria-label="Sentry RUM and Core Web Vitals">
        <div className={styles.telemetryInner}>
          <span className={styles.telemetryTitle}>
            <Activity size={15} aria-hidden="true" /> Observability:{' '}
            {isSentryConfigured() ? 'Sentry RUM Active' : 'Sentry RUM Armed (Set VITE_SENTRY_DSN)'}
          </span>
          <div className={styles.vitalsRow}>
            {vitals.length > 0 ? (
              vitals.map((v) => (
                <span key={v.name} className={styles.vitalBadge} data-rating={v.rating}>
                  {v.name}: {v.value}
                  {v.unit === 'millisecond' ? 'ms' : ''}
                </span>
              ))
            ) : (
              <span className={styles.vitalBadge}>
                Budgets: LCP &lt; 2.5s • INP &lt; 200ms • CLS &lt; 0.1
              </span>
            )}
          </div>
        </div>
      </footer>

      <AuthDialog
        open={authDialogOpen}
        onClose={() => setAuthDialogOpen(false)}
        onSignIn={signIn}
        onRegister={register}
      />
    </div>
  );
};

export default App;
