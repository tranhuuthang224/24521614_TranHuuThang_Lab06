import { z } from 'zod';

/**
 * Strict Zod v4 Post Schema Contract (Lab 6 Sprint 1 — Slide 23)
 * Validates every real-time Pusher delta payload and API response at runtime.
 */
export const PostSchema = z.object({
  _id: z.string().min(1),
  authorUid: z.string().min(1),
  username: z.string().min(1).max(80),
  caption: z.string().min(1).max(1000),
  mediaUrl: z.string().url(),
  createdAt: z.string().datetime(),
  matchTag: z.string().max(60).optional(),
  clientRequestId: z.string().max(80).optional(),
  verifiedCount: z.number().int().nonnegative().optional(),
  likeCount: z.number().int().nonnegative().optional(),
  moderatorVerified: z.boolean().optional(),
  optimistic: z.boolean().optional(),
  pendingSync: z.boolean().optional(),
});

export type Post = z.infer<typeof PostSchema>;

export const StorySchema = z.object({
  _id: z.string().min(1),
  playerHandle: z.string().min(1).max(40),
  matchPhase: z.string().min(1).max(60),
  summary: z.string().min(1).max(280),
  timestamp: z.string().datetime(),
  severity: z.enum(['verified', 'urgent', 'telemetry']),
  thumbnailUrl: z.string().url(),
});

export type Story = z.infer<typeof StorySchema>;

export interface PostProps {
  post: Post;
  onToggleLike?: (postId: string, liked: boolean) => void;
  onToggleVerify?: (postId: string, verified: boolean) => void;
  onShare?: (post: Post) => void;
}

export interface StoryProps {
  stories: Story[];
  activeStoryId: string | null;
  onSelectStory: (story: Story) => void;
}

export const EvidenceSubmissionSchema = z.object({
  caption: z
    .string()
    .trim()
    .min(5, 'Evidence caption must be at least 5 characters.')
    .max(500, 'Evidence caption must not exceed 500 characters.'),
  matchTag: z
    .string()
    .trim()
    .min(2, 'Match tag is required.')
    .max(60, 'Match tag must be at most 60 characters.'),
});

export type EvidenceSubmission = z.infer<typeof EvidenceSubmissionSchema>;
