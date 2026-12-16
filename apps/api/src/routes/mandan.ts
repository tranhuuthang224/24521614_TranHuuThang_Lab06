import crypto from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import Pusher from 'pusher';
import { z } from 'zod';
import { verifyFirebaseToken } from '../middleware/auth';
import { HttpError } from '../middleware/errorHandler';

export type MatchResult = 'L' | 'D' | 'W';

export interface ManDanMatchRecord {
  _id: string;
  matchday: number;
  opponent: string;
  venue: 'Home' | 'Away';
  goalsFor: number;
  goalsAgainst: number;
  result: MatchResult;
  playedAt: string;
}

export interface FanReactionStory {
  _id: string;
  author: string;
  mood: 'crisis' | 'gallows-humor' | 'hopeful';
  matchTag: string;
  message: string;
  createdAt: string;
}

export interface LeagueStandingRow {
  rank: number;
  club: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalDifference: number;
  points: number;
  zone: 'safe' | 'relegation' | 'second-from-bottom' | 'bottom';
  isManDanFc: boolean;
}

export interface ManDanTrackerSnapshot {
  clubName: string;
  consecutiveLosses: number;
  longestLosingStreak: number;
  rank: number;
  totalTeams: number;
  isSecondFromBottom: boolean;
  points: number;
  goalDifference: number;
  pointsToSafety: number;
  pointsAboveBottom: number;
  standings: LeagueStandingRow[];
  matches: ManDanMatchRecord[];
  fanStories: FanReactionStory[];
}

export const CreateManDanMatchSchema = z.object({
  opponent: z
    .string()
    .trim()
    .min(2, 'Opponent club name is required.')
    .max(80, 'Opponent name is too long.'),
  venue: z.enum(['Home', 'Away']).default('Home'),
  goalsFor: z.number().int().min(0).max(20),
  goalsAgainst: z.number().int().min(0).max(20),
});

export const CreateFanReactionSchema = z.object({
  mood: z.enum(['crisis', 'gallows-humor', 'hopeful']).default('crisis'),
  matchTag: z.string().trim().min(2).max(60),
  message: z
    .string()
    .trim()
    .min(5, 'Fan reaction must be at least 5 characters.')
    .max(320, 'Fan reaction must be at most 320 characters.'),
});

export function deriveMatchResult(goalsFor: number, goalsAgainst: number): MatchResult {
  if (goalsFor > goalsAgainst) return 'W';
  if (goalsFor < goalsAgainst) return 'L';
  return 'D';
}

/**
 * Pure consecutive losing-streak calculator (Homework 3 streak-edge regression core):
 * Sorts matches newest-first by `matchday` and counts contiguous `'L'` results from the latest match.
 * A single `'D'` or `'W'` immediately resets the active losing streak to `0`.
 */
export function computeConsecutiveLosingStreak(
  matches: readonly Pick<ManDanMatchRecord, 'matchday' | 'result'>[],
): { current: number; longest: number } {
  if (matches.length === 0) {
    return { current: 0, longest: 0 };
  }

  const orderedAsc = [...matches].sort((a, b) => a.matchday - b.matchday);
  let longest = 0;
  let running = 0;
  for (const match of orderedAsc) {
    if (match.result === 'L') {
      running += 1;
      if (running > longest) longest = running;
    } else {
      running = 0;
    }
  }

  let current = 0;
  for (let i = orderedAsc.length - 1; i >= 0; i -= 1) {
    if (orderedAsc[i]?.result === 'L') {
      current += 1;
    } else {
      break;
    }
  }

  return { current, longest };
}

const INITIAL_MATCHES: ManDanMatchRecord[] = [
  {
    _id: 'md-14',
    matchday: 14,
    opponent: 'S3T United',
    venue: 'Home',
    goalsFor: 2,
    goalsAgainst: 1,
    result: 'W',
    playedAt: '2026-11-12T19:00:00.000Z',
  },
  {
    _id: 'md-15',
    matchday: 15,
    opponent: 'Saigon Harbor FC',
    venue: 'Away',
    goalsFor: 0,
    goalsAgainst: 2,
    result: 'L',
    playedAt: '2026-11-19T19:00:00.000Z',
  },
  {
    _id: 'md-16',
    matchday: 16,
    opponent: 'Thu Duc Athletic',
    venue: 'Home',
    goalsFor: 1,
    goalsAgainst: 3,
    result: 'L',
    playedAt: '2026-11-26T19:00:00.000Z',
  },
  {
    _id: 'md-17',
    matchday: 17,
    opponent: 'UIT Titans',
    venue: 'Away',
    goalsFor: 0,
    goalsAgainst: 1,
    result: 'L',
    playedAt: '2026-12-03T19:00:00.000Z',
  },
  {
    _id: 'md-18',
    matchday: 18,
    opponent: 'VNU Rangers',
    venue: 'Home',
    goalsFor: 1,
    goalsAgainst: 2,
    result: 'L',
    playedAt: '2026-12-09T19:00:00.000Z',
  },
  {
    _id: 'md-19',
    matchday: 19,
    opponent: 'Dong Nai Rovers',
    venue: 'Away',
    goalsFor: 0,
    goalsAgainst: 3,
    result: 'L',
    playedAt: '2026-12-14T19:00:00.000Z',
  },
];

const INITIAL_REACTIONS: FanReactionStory[] = [
  {
    _id: 'fan-01',
    author: 'ManDan_Ultra99',
    mood: 'crisis',
    matchTag: 'MD 19 • 0–3 Away',
    message:
      '5 straight defeats and stuck 19th (2nd from bottom). We conceded 3 goals from set pieces alone!',
    createdAt: '2026-12-14T21:15:00.000Z',
  },
  {
    _id: 'fan-02',
    author: 'StandB_Drummer',
    mood: 'gallows-humor',
    matchTag: 'MD 18 • 1–2 Home',
    message:
      'At least our Lighthouse accessibility score is higher than our points total this month.',
    createdAt: '2026-12-09T21:40:00.000Z',
  },
  {
    _id: 'fan-03',
    author: 'UIT_TacticsRoom',
    mood: 'hopeful',
    matchTag: 'MD 20 Preview',
    message:
      'Only 3 points behind 17th place — one home win next week snaps the streak and lifts us out of 19th.',
    createdAt: '2026-12-15T09:00:00.000Z',
  },
];

// Baseline before Matchday 14 (13 matches played: 2W 3D 8L, 9 pts, GD -11)
const BASELINE_PLAYED = 13;
const BASELINE_WINS = 2;
const BASELINE_DRAWS = 3;
const BASELINE_LOSSES = 8;
const BASELINE_GD = -11;

interface RivalClubSeed {
  club: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalDifference: number;
  points: number;
}

const BOTTOM_ZONE_RIVALS: RivalClubSeed[] = [
  { club: 'Binh Duong City', played: 19, won: 5, drawn: 4, lost: 10, goalDifference: -9, points: 19 },
  { club: 'Can Tho Wanderers', played: 19, won: 4, drawn: 3, lost: 12, goalDifference: -13, points: 15 },
  { club: 'Da Nang Harbors', played: 19, won: 3, drawn: 4, lost: 12, goalDifference: -15, points: 13 },
  { club: 'Ben Tre Sporting', played: 19, won: 2, drawn: 4, lost: 13, goalDifference: -22, points: 10 },
];

export function computeManDanTrackerState(
  matches: readonly ManDanMatchRecord[],
  fanStories: readonly FanReactionStory[],
): ManDanTrackerSnapshot {
  const streak = computeConsecutiveLosingStreak(matches);

  let won = BASELINE_WINS;
  let drawn = BASELINE_DRAWS;
  let lost = BASELINE_LOSSES;
  let gd = BASELINE_GD;

  for (const m of matches) {
    if (m.result === 'W') won += 1;
    else if (m.result === 'D') drawn += 1;
    else lost += 1;
    gd += m.goalsFor - m.goalsAgainst;
  }

  const played = BASELINE_PLAYED + matches.length;
  const points = won * 3 + drawn;

  const combined = [
    ...BOTTOM_ZONE_RIVALS.map((r) => ({ ...r, isManDanFc: false })),
    {
      club: 'Man Dan FC',
      played,
      won,
      drawn,
      lost,
      goalDifference: gd,
      points,
      isManDanFc: true,
    },
  ].sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    return b.goalDifference - a.goalDifference;
  });

  // Ranks 16..20 of a 20-team league
  const standings: LeagueStandingRow[] = combined.map((team, idx) => {
    const rank = 16 + idx;
    const zone: LeagueStandingRow['zone'] =
      rank <= 17
        ? 'safe'
        : rank === 19
          ? 'second-from-bottom'
          : rank === 20
            ? 'bottom'
            : 'relegation';
    return {
      rank,
      club: team.club,
      played: team.played,
      won: team.won,
      drawn: team.drawn,
      lost: team.lost,
      goalDifference: team.goalDifference,
      points: team.points,
      zone,
      isManDanFc: team.isManDanFc,
    };
  });

  const manDanRow = standings.find((r) => r.isManDanFc);
  const safetyRow = standings.find((r) => r.rank === 17);
  const bottomRow = standings.find((r) => r.rank === 20);

  const rank = manDanRow?.rank ?? 19;
  const pointsToSafety = Math.max(0, (safetyRow?.points ?? 15) - points);
  const pointsAboveBottom = points - (bottomRow?.points ?? 10);

  const orderedDesc = [...matches].sort((a, b) => b.matchday - a.matchday);

  return {
    clubName: 'Man Dan FC',
    consecutiveLosses: streak.current,
    longestLosingStreak: streak.longest,
    rank,
    totalTeams: 20,
    isSecondFromBottom: rank === 19,
    points,
    goalDifference: gd,
    pointsToSafety,
    pointsAboveBottom,
    standings,
    matches: orderedDesc,
    fanStories: [...fanStories],
  };
}

let matchStore: ManDanMatchRecord[] = [...INITIAL_MATCHES];
let reactionStore: FanReactionStory[] = [...INITIAL_REACTIONS];

function createOptionalPusher(): Pusher | null {
  if (
    process.env.PUSHER_APP_ID &&
    process.env.PUSHER_KEY &&
    process.env.PUSHER_SECRET &&
    process.env.PUSHER_CLUSTER
  ) {
    return new Pusher({
      appId: process.env.PUSHER_APP_ID,
      key: process.env.PUSHER_KEY,
      secret: process.env.PUSHER_SECRET,
      cluster: process.env.PUSHER_CLUSTER,
      useTLS: true,
    });
  }
  return null;
}

export function createManDanRouter(): Router {
  const router = Router();
  const pusher = createOptionalPusher();

  router.get('/tracker', (_req: Request, res: Response) => {
    res.json(computeManDanTrackerState(matchStore, reactionStore));
  });

  router.post('/matches', verifyFirebaseToken, async (req: Request, res: Response) => {
    const parsed = CreateManDanMatchSchema.parse(req.body);
    const nextMatchday =
      matchStore.reduce((max, item) => Math.max(max, item.matchday), 0) + 1;

    const record: ManDanMatchRecord = {
      _id: `md-${nextMatchday}-${crypto.randomUUID().slice(0, 6)}`,
      matchday: nextMatchday,
      opponent: parsed.opponent,
      venue: parsed.venue,
      goalsFor: parsed.goalsFor,
      goalsAgainst: parsed.goalsAgainst,
      result: deriveMatchResult(parsed.goalsFor, parsed.goalsAgainst),
      playedAt: new Date().toISOString(),
    };

    matchStore.push(record);
    const snapshot = computeManDanTrackerState(matchStore, reactionStore);

    if (pusher) {
      await pusher.trigger('mandan', 'match-logged', snapshot);
    }

    res.status(201).json(snapshot);
  });

  router.post('/reactions', verifyFirebaseToken, async (req: Request, res: Response) => {
    const parsed = CreateFanReactionSchema.parse(req.body);
    const user = req.user;
    if (!user) {
      throw new HttpError(401, 'Unauthorized');
    }

    const story: FanReactionStory = {
      _id: `fan-${crypto.randomUUID().slice(0, 8)}`,
      author: user.displayName,
      mood: parsed.mood,
      matchTag: parsed.matchTag,
      message: parsed.message,
      createdAt: new Date().toISOString(),
    };

    reactionStore.unshift(story);
    res.status(201).json(story);
  });

  return router;
}

export function resetManDanStoreForTests(): void {
  matchStore = [...INITIAL_MATCHES];
  reactionStore = [...INITIAL_REACTIONS];
}
