import React, { useEffect, useState } from 'react';
import { LogIn, LogOut, ShieldAlert } from 'lucide-react';
import { INITIAL_POSTS, INITIAL_STORIES } from './data/seedEvidence';
import { useAuth } from './hooks/useAuth';
import { usePusherDelta } from './hooks/useSocialFeed';
import { StoriesStrip } from './components/StoriesStrip';
import { MediaUpload } from './components/MediaUpload';
import { PostStream } from './components/PostStream';
import { AuthDialog } from './components/AuthDialog';
import { PostSchema, type Post, type Story } from './types/post';
import styles from './App.module.css';

export const App: React.FC = () => {
  const { user, signIn, register, signOut } = useAuth();
  const {
    posts,
    prependPost,
    addOptimisticPost,
    rollbackOptimisticPost,
    replacePosts,
  } = usePusherDelta(INITIAL_POSTS);
  const [activeStoryId, setActiveStoryId] = useState<string | null>(
    INITIAL_STORIES[0]?._id ?? null,
  );
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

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
                UIT-S3T Lab 6 • Typed Social Evidence Feed &amp; Signed Media Pipeline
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
          onPostPublished={(created) => {
            prependPost(created);
          }}
        />

        <PostStream posts={posts} onSharePost={handleSharePost} />
      </main>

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
