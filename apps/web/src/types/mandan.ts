import { z } from 'zod';

export const MatchResultSchema = z.enum(['L', 'D', 'W']);
export type MatchResult = z.infer<typeof MatchResultSchema>;

export const ManDanMatchSchema = z.object({
  _id: z.string().min(1),
  matchday: z.number().int().positive(),
  opponent: z.string().min(2).max(80),
  venue: z.enum(['Home', 'Away']),
  goalsFor: z.number().int().min(0).max(20),
  goalsAgainst: z.number().int().min(0).max(20),
  result: MatchResultSchema,
  playedAt: z.string().datetime(),
});

export type ManDanMatch = z.infer<typeof ManDanMatchSchema>;

export const FanReactionStorySchema = z.object({
  _id: z.string().min(1),
  author: z.string().min(1).max(60),
  mood: z.enum(['crisis', 'gallows-humor', 'hopeful']),
  matchTag: z.string().min(2).max(60),
  message: z.string().min(5).max(320),
  createdAt: z.string().datetime(),
});

export type FanReactionStory = z.infer<typeof FanReactionStorySchema>;

export const LeagueStandingRowSchema = z.object({
  rank: z.number().int().min(1).max(20),
  club: z.string().min(1),
  played: z.number().int().nonnegative(),
  won: z.number().int().nonnegative(),
  drawn: z.number().int().nonnegative(),
  lost: z.number().int().nonnegative(),
  goalDifference: z.number().int(),
  points: z.number().int().nonnegative(),
  zone: z.enum(['safe', 'relegation', 'second-from-bottom', 'bottom']),
  isManDanFc: z.boolean(),
});

export type LeagueStandingRow = z.infer<typeof LeagueStandingRowSchema>;

export const ManDanTrackerSnapshotSchema = z.object({
  clubName: z.string(),
  consecutiveLosses: z.number().int().nonnegative(),
  longestLosingStreak: z.number().int().nonnegative(),
  rank: z.number().int().min(1).max(20),
  totalTeams: z.number().int().positive(),
  isSecondFromBottom: z.boolean(),
  points: z.number().int().nonnegative(),
  goalDifference: z.number().int(),
  pointsToSafety: z.number().int().nonnegative(),
  pointsAboveBottom: z.number().int(),
  standings: z.array(LeagueStandingRowSchema),
  matches: z.array(ManDanMatchSchema),
  fanStories: z.array(FanReactionStorySchema),
});

export type ManDanTrackerSnapshot = z.infer<typeof ManDanTrackerSnapshotSchema>;

export const LogMatchInputSchema = z.object({
  opponent: z.string().trim().min(2, 'Opponent club name is required.').max(80),
  venue: z.enum(['Home', 'Away']),
  goalsFor: z.number().int().min(0, 'Goals must be >= 0.').max(20),
  goalsAgainst: z.number().int().min(0, 'Goals conceded must be >= 0.').max(20),
});
