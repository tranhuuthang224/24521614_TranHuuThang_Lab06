import React, { useEffect, useId, useState } from 'react';
import { Flame, MessageSquarePlus, ShieldCheck, TrendingDown, Trophy } from 'lucide-react';
import {
  buildManDanSnapshot,
  deriveMatchResult,
  INITIAL_MANDAN_SNAPSHOT,
} from '../data/seedManDan';
import {
  FanReactionStorySchema,
  LogMatchInputSchema,
  ManDanTrackerSnapshotSchema,
  type FanReactionStory,
  type ManDanMatch,
  type ManDanTrackerSnapshot,
} from '../types/mandan';
import type { AuthSessionUser } from '../types/auth';
import styles from '../App.module.css';

export interface ManDanTrackerProps {
  user: AuthSessionUser | null;
  apiBaseUrl?: string;
  onRequireAuth: () => void;
}

/**
 * Homework 3 Deliverable (Slides 21 & 32):
 * Man Dan FC Consecutive Losing-Streak, 2nd-from-Bottom Relegation Standings Delta,
 * & Post-Match Fan Reaction Stories Dashboard.
 */
export const ManDanTracker: React.FC<ManDanTrackerProps> = ({
  user,
  apiBaseUrl = import.meta.env.VITE_API_BASE_URL ?? '',
  onRequireAuth,
}) => {
  const opponentId = useId();
  const venueId = useId();
  const goalsForId = useId();
  const goalsAgainstId = useId();
  const moodId = useId();
  const reactionMsgId = useId();

  const [snapshot, setSnapshot] = useState<ManDanTrackerSnapshot>(INITIAL_MANDAN_SNAPSHOT);
  const [opponent, setOpponent] = useState('Long An FC');
  const [venue, setVenue] = useState<'Home' | 'Away'>('Home');
  const [goalsFor, setGoalsFor] = useState('0');
  const [goalsAgainst, setGoalsAgainst] = useState('2');
  const [matchError, setMatchError] = useState<string | null>(null);
  const [matchStatus, setMatchStatus] = useState<string | null>(null);
  const [loggingMatch, setLoggingMatch] = useState(false);

  const [mood, setMood] = useState<'crisis' | 'gallows-humor' | 'hopeful'>('crisis');
  const [reactionMessage, setReactionMessage] = useState('');
  const [reactionError, setReactionError] = useState<string | null>(null);
  const [reactionStatus, setReactionStatus] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const base = apiBaseUrl.replace(/\/$/, '');

    void (async () => {
      try {
        const res = await fetch(`${base}/api/v2/mandan/tracker`, {
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data: unknown = await res.json();
        const parsed = ManDanTrackerSnapshotSchema.safeParse(data);
        if (parsed.success) {
          setSnapshot(parsed.data);
        }
      } catch {
        // Standalone offline fallback uses INITIAL_MANDAN_SNAPSHOT
      }
    })();

    return () => {
      controller.abort();
    };
  }, [apiBaseUrl]);

  const handleLogMatch = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMatchError(null);
    setMatchStatus(null);

    const parsed = LogMatchInputSchema.safeParse({
      opponent,
      venue,
      goalsFor: Number(goalsFor),
      goalsAgainst: Number(goalsAgainst),
    });

    if (!parsed.success) {
      setMatchError(parsed.error.issues[0]?.message ?? 'Invalid match input.');
      return;
    }

    setLoggingMatch(true);
    try {
      if (user) {
        const idToken = await user.getIdToken();
        const base = apiBaseUrl.replace(/\/$/, '');
        const res = await fetch(`${base}/api/v2/mandan/matches`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify(parsed.data),
        });

        if (res.ok) {
          const updated = ManDanTrackerSnapshotSchema.safeParse(await res.json());
          if (updated.success) {
            setSnapshot(updated.data);
            setMatchStatus(
              updated.data.consecutiveLosses === 0
                ? 'Streak snapped! Consecutive losing streak reset to 0.'
                : `Matchday logged — active losing streak is now ${updated.data.consecutiveLosses}.`,
            );
            return;
          }
        }
      }

      // Deterministic local state update fallback (allows instant testing even offline)
      const nextMd =
        snapshot.matches.reduce((max, item) => Math.max(max, item.matchday), 0) + 1;
      const newMatch: ManDanMatch = {
        _id: `local-md-${nextMd}-${crypto.randomUUID().slice(0, 6)}`,
        matchday: nextMd,
        opponent: parsed.data.opponent,
        venue: parsed.data.venue,
        goalsFor: parsed.data.goalsFor,
        goalsAgainst: parsed.data.goalsAgainst,
        result: deriveMatchResult(parsed.data.goalsFor, parsed.data.goalsAgainst),
        playedAt: new Date().toISOString(),
      };
      const nextSnapshot = buildManDanSnapshot(
        [...snapshot.matches, newMatch],
        snapshot.fanStories,
      );
      setSnapshot(nextSnapshot);
      setMatchStatus(
        nextSnapshot.consecutiveLosses === 0
          ? 'Streak snapped! Consecutive losing streak reset to 0.'
          : `Matchday logged — active losing streak is now ${nextSnapshot.consecutiveLosses}.`,
      );
    } catch (err) {
      setMatchError(err instanceof Error ? err.message : 'Failed to log match result.');
    } finally {
      setLoggingMatch(false);
    }
  };

  const handleSubmitReaction = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setReactionError(null);
    setReactionStatus(null);

    if (!user) {
      onRequireAuth();
      return;
    }

    const trimmed = reactionMessage.trim();
    if (trimmed.length < 5) {
      setReactionError('Fan reaction must be at least 5 characters.');
      return;
    }

    const latestMd = snapshot.matches[0]?.matchday ?? 19;
    const matchTag = `MD ${latestMd} Reaction`;

    try {
      const idToken = await user.getIdToken();
      const base = apiBaseUrl.replace(/\/$/, '');
      const res = await fetch(`${base}/api/v2/mandan/reactions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ mood, matchTag, message: trimmed }),
      });

      if (res.ok) {
        const parsedStory = FanReactionStorySchema.safeParse(await res.json());
        if (parsedStory.success) {
          setSnapshot((prev) => ({
            ...prev,
            fanStories: [parsedStory.data, ...prev.fanStories],
          }));
          setReactionMessage('');
          setReactionStatus('Fan reaction story published!');
          return;
        }
      }
    } catch {
      // Fallback local reaction append when API offline
    }

    const localStory: FanReactionStory = {
      _id: `fan-local-${crypto.randomUUID().slice(0, 6)}`,
      author: user.displayName,
      mood,
      matchTag,
      message: trimmed,
      createdAt: new Date().toISOString(),
    };
    setSnapshot((prev) => ({
      ...prev,
      fanStories: [localStory, ...prev.fanStories],
    }));
    setReactionMessage('');
    setReactionStatus('Fan reaction story published!');
  };

  return (
    <div className={styles.trackerStack}>
      <section aria-labelledby="mandan-kpi-heading" className={styles.card}>
        <div className={styles.sectionHeader}>
          <h2 id="mandan-kpi-heading" className={styles.sectionTitle}>
            Man Dan FC Crisis &amp; Losing-Streak Dashboard
          </h2>
          <span
            className={
              snapshot.isSecondFromBottom ? styles.crisisPill : styles.safePill
            }
          >
            {snapshot.isSecondFromBottom
              ? `Rank #${snapshot.rank}/${snapshot.totalTeams} • 2nd from Bottom`
              : `Rank #${snapshot.rank}/${snapshot.totalTeams}`}
          </span>
        </div>

        <div className={styles.kpiGrid} aria-live="polite">
          <div className={styles.kpiCard} data-alert={snapshot.consecutiveLosses >= 3}>
            <span className={styles.kpiLabel}>
              <Flame size={16} aria-hidden="true" /> Consecutive Losing Streak
            </span>
            <strong className={styles.kpiValue} data-testid="losing-streak-count">
              {snapshot.consecutiveLosses}
            </strong>
            <span className={styles.kpiSub}>
              {snapshot.consecutiveLosses === 0
                ? 'Active streak snapped!'
                : `Longest this season: ${snapshot.longestLosingStreak}`}
            </span>
          </div>

          <div className={styles.kpiCard}>
            <span className={styles.kpiLabel}>
              <TrendingDown size={16} aria-hidden="true" /> Relegation Table Delta
            </span>
            <strong className={styles.kpiValue} data-testid="mandan-rank">
              #{snapshot.rank} / {snapshot.totalTeams}
            </strong>
            <span className={styles.kpiSub}>
              {snapshot.isSecondFromBottom
                ? '2nd from bottom (Relegation Zone)'
                : snapshot.rank <= 17
                  ? 'Above relegation line'
                  : 'Relegation Zone'}
            </span>
          </div>

          <div className={styles.kpiCard}>
            <span className={styles.kpiLabel}>
              <Trophy size={16} aria-hidden="true" /> Points Gap to 17th Safety
            </span>
            <strong className={styles.kpiValue}>
              {snapshot.pointsToSafety === 0 ? 'SAFE' : `-${snapshot.pointsToSafety} pts`}
            </strong>
            <span className={styles.kpiSub}>
              {snapshot.points} pts total •{' '}
              {snapshot.pointsAboveBottom >= 0
                ? `+${snapshot.pointsAboveBottom} pts above 20th`
                : `${snapshot.pointsAboveBottom} pts vs 20th`}
            </span>
          </div>
        </div>
      </section>

      <section aria-labelledby="mandan-table-heading" className={styles.card}>
        <div className={styles.sectionHeader}>
          <h2 id="mandan-table-heading" className={styles.sectionTitle}>
            Bottom-Five Relegation Standings
          </h2>
          <span className={styles.pill}>Live Standings Delta</span>
        </div>

        <div className={styles.tableWrapper}>
          <table className={styles.standingsTable}>
            <caption className={styles.tableCaption}>
              League positions 16 through 20 highlighting Man Dan FC relegation battle
            </caption>
            <thead>
              <tr>
                <th scope="col">Pos</th>
                <th scope="col">Club</th>
                <th scope="col">P</th>
                <th scope="col">W</th>
                <th scope="col">D</th>
                <th scope="col">L</th>
                <th scope="col">GD</th>
                <th scope="col">Pts</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {snapshot.standings.map((row) => (
                <tr
                  key={row.club}
                  className={row.isManDanFc ? styles.manDanRow : undefined}
                >
                  <td>#{row.rank}</td>
                  <td>
                    <strong>{row.club}</strong>
                  </td>
                  <td>{row.played}</td>
                  <td>{row.won}</td>
                  <td>{row.drawn}</td>
                  <td>{row.lost}</td>
                  <td>{row.goalDifference > 0 ? `+${row.goalDifference}` : row.goalDifference}</td>
                  <td>
                    <strong>{row.points}</strong>
                  </td>
                  <td>
                    <span
                      className={
                        row.zone === 'safe' ? styles.verifiedBadge : styles.crisisBadge
                      }
                    >
                      {row.zone === 'second-from-bottom'
                        ? '2nd from Bottom'
                        : row.zone === 'safe'
                          ? 'Safe'
                          : row.zone === 'bottom'
                            ? 'Bottom'
                            : 'Relegation'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="mandan-log-heading" className={styles.card}>
        <div className={styles.sectionHeader}>
          <h2 id="mandan-log-heading" className={styles.sectionTitle}>
            Log Next Matchday Result (Streak Edge Verifier)
          </h2>
          <span className={styles.pill}>Real-Time Streak Recalculation</span>
        </div>

        <form className={styles.form} onSubmit={handleLogMatch} noValidate>
          <div className={styles.fieldRow}>
            <div className={styles.field}>
              <label htmlFor={opponentId} className={styles.label}>
                Opponent Club
              </label>
              <input
                id={opponentId}
                type="text"
                className={styles.input}
                value={opponent}
                onChange={(e) => setOpponent(e.target.value)}
                required
              />
            </div>

            <div className={styles.field}>
              <label htmlFor={venueId} className={styles.label}>
                Venue
              </label>
              <select
                id={venueId}
                className={styles.input}
                value={venue}
                onChange={(e) => setVenue(e.target.value === 'Away' ? 'Away' : 'Home')}
              >
                <option value="Home">Home</option>
                <option value="Away">Away</option>
              </select>
            </div>
          </div>

          <div className={styles.fieldRow}>
            <div className={styles.field}>
              <label htmlFor={goalsForId} className={styles.label}>
                Man Dan FC Goals
              </label>
              <input
                id={goalsForId}
                type="number"
                min={0}
                max={20}
                className={styles.input}
                value={goalsFor}
                onChange={(e) => setGoalsFor(e.target.value)}
                required
              />
            </div>

            <div className={styles.field}>
              <label htmlFor={goalsAgainstId} className={styles.label}>
                Opponent Goals
              </label>
              <input
                id={goalsAgainstId}
                type="number"
                min={0}
                max={20}
                className={styles.input}
                value={goalsAgainst}
                onChange={(e) => setGoalsAgainst(e.target.value)}
                required
              />
            </div>
          </div>

          {matchError && (
            <p role="alert" className={styles.errorAlert}>
              {matchError}
            </p>
          )}
          {matchStatus && (
            <p role="status" className={styles.statusBanner}>
              {matchStatus}
            </p>
          )}

          <div className={styles.formFooter}>
            <span className={styles.helperText}>
              Recent form:{' '}
              {snapshot.matches
                .slice(0, 6)
                .map((m) => `MD${m.matchday}:${m.result}`)
                .join(' • ')}
            </span>
            <button type="submit" className={styles.primaryButton} disabled={loggingMatch}>
              <ShieldCheck size={18} aria-hidden="true" />
              <span>{loggingMatch ? 'Recording...' : 'Record Match Result'}</span>
            </button>
          </div>
        </form>
      </section>

      <section aria-labelledby="mandan-fans-heading" className={styles.card}>
        <div className={styles.sectionHeader}>
          <h2 id="mandan-fans-heading" className={styles.sectionTitle}>
            Post-Match Fan Reaction Stories
          </h2>
          <span className={styles.pill}>{snapshot.fanStories.length} Stories</span>
        </div>

        <form className={styles.form} onSubmit={handleSubmitReaction} noValidate>
          <div className={styles.fieldRow}>
            <div className={styles.field}>
              <label htmlFor={moodId} className={styles.label}>
                Supporter Mood
              </label>
              <select
                id={moodId}
                className={styles.input}
                value={mood}
                onChange={(e) =>
                  setMood(
                    e.target.value === 'hopeful'
                      ? 'hopeful'
                      : e.target.value === 'gallows-humor'
                        ? 'gallows-humor'
                        : 'crisis',
                  )
                }
              >
                <option value="crisis">Crisis Alert</option>
                <option value="gallows-humor">Gallows Humor</option>
                <option value="hopeful">Still Hopeful</option>
              </select>
            </div>

            <div className={styles.field}>
              <label htmlFor={reactionMsgId} className={styles.label}>
                Post-Match Fan Reaction
              </label>
              <input
                id={reactionMsgId}
                type="text"
                className={styles.input}
                placeholder="Share your full-time verdict from the stands..."
                value={reactionMessage}
                onChange={(e) => setReactionMessage(e.target.value)}
                required
              />
            </div>
          </div>

          {reactionError && (
            <p role="alert" className={styles.errorAlert}>
              {reactionError}
            </p>
          )}
          {reactionStatus && (
            <p role="status" className={styles.statusBanner}>
              {reactionStatus}
            </p>
          )}

          <div className={styles.formFooter}>
            <span className={styles.helperText}>
              {user
                ? `Posting reaction as ${user.displayName}`
                : 'Sign in to post a supporter reaction story.'}
            </span>
            <button type="submit" className={styles.secondaryButton}>
              <MessageSquarePlus size={18} aria-hidden="true" />
              <span>Post Fan Reaction</span>
            </button>
          </div>
        </form>

        <div className={styles.reactionList} role="list" aria-label="Fan reaction stories">
          {snapshot.fanStories.map((story) => (
            <article key={story._id} role="listitem" className={styles.reactionCard}>
              <header className={styles.postHeader}>
                <div className={styles.postSubline}>
                  <strong>{story.author}</strong>
                  <span className={styles.tagBadge}>{story.matchTag}</span>
                </div>
                <time dateTime={story.createdAt} className={styles.postTimestamp}>
                  {new Date(story.createdAt).toLocaleString()}
                </time>
              </header>
              <p className={styles.postCaption}>{story.message}</p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
};
