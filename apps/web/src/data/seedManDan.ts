import type {
  FanReactionStory,
  LeagueStandingRow,
  ManDanMatch,
  ManDanTrackerSnapshot,
  MatchResult,
} from '../types/mandan';

export function deriveMatchResult(goalsFor: number, goalsAgainst: number): MatchResult {
  if (goalsFor > goalsAgainst) return 'W';
  if (goalsFor < goalsAgainst) return 'L';
  return 'D';
}

export function computeConsecutiveLosingStreak(
  matches: readonly Pick<ManDanMatch, 'matchday' | 'result'>[],
): { current: number; longest: number } {
  if (matches.length === 0) return { current: 0, longest: 0 };

  const asc = [...matches].sort((a, b) => a.matchday - b.matchday);
  let longest = 0;
  let running = 0;
  for (const m of asc) {
    if (m.result === 'L') {
      running += 1;
      if (running > longest) longest = running;
    } else {
      running = 0;
    }
  }

  let current = 0;
  for (let i = asc.length - 1; i >= 0; i -= 1) {
    if (asc[i]?.result === 'L') {
      current += 1;
    } else {
      break;
    }
  }

  return { current, longest };
}

export const INITIAL_MANDAN_MATCHES: ManDanMatch[] = [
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

export const INITIAL_FAN_STORIES: FanReactionStory[] = [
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

const RIVALS = [
  { club: 'Binh Duong City', played: 19, won: 5, drawn: 4, lost: 10, goalDifference: -9, points: 19 },
  { club: 'Can Tho Wanderers', played: 19, won: 4, drawn: 3, lost: 12, goalDifference: -13, points: 15 },
  { club: 'Da Nang Harbors', played: 19, won: 3, drawn: 4, lost: 12, goalDifference: -15, points: 13 },
  { club: 'Ben Tre Sporting', played: 19, won: 2, drawn: 4, lost: 13, goalDifference: -22, points: 10 },
];

export function buildManDanSnapshot(
  matches: readonly ManDanMatch[],
  fanStories: readonly FanReactionStory[],
): ManDanTrackerSnapshot {
  const streak = computeConsecutiveLosingStreak(matches);

  let won = 2;
  let drawn = 3;
  let lost = 8;
  let gd = -11;

  for (const m of matches) {
    if (m.result === 'W') won += 1;
    else if (m.result === 'D') drawn += 1;
    else lost += 1;
    gd += m.goalsFor - m.goalsAgainst;
  }

  const played = 13 + matches.length;
  const points = won * 3 + drawn;

  const combined = [
    ...RIVALS.map((r) => ({ ...r, isManDanFc: false })),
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
  ].sort((a, b) =>
    b.points !== a.points ? b.points - a.points : b.goalDifference - a.goalDifference,
  );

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
    return { ...team, rank, zone };
  });

  const manDanRow = standings.find((r) => r.isManDanFc);
  const safetyRow = standings.find((r) => r.rank === 17);
  const bottomRow = standings.find((r) => r.rank === 20);

  const rank = manDanRow?.rank ?? 19;
  return {
    clubName: 'Man Dan FC',
    consecutiveLosses: streak.current,
    longestLosingStreak: streak.longest,
    rank,
    totalTeams: 20,
    isSecondFromBottom: rank === 19,
    points,
    goalDifference: gd,
    pointsToSafety: Math.max(0, (safetyRow?.points ?? 15) - points),
    pointsAboveBottom: points - (bottomRow?.points ?? 10),
    standings,
    matches: [...matches].sort((a, b) => b.matchday - a.matchday),
    fanStories: [...fanStories],
  };
}

export const INITIAL_MANDAN_SNAPSHOT: ManDanTrackerSnapshot = buildManDanSnapshot(
  INITIAL_MANDAN_MATCHES,
  INITIAL_FAN_STORIES,
);
