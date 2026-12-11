import { z } from 'zod';

/**
 * Exercise 0.1 — Strict Auth & Registration Zod Contracts (Slide 7)
 */
export const AuthCredentialsSchema = z.object({
  email: z.string().trim().email('Please provide a valid email address.'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters long.')
    .max(128, 'Password is too long.'),
});

export type AuthCredentials = z.infer<typeof AuthCredentialsSchema>;

export const RegistrationPayloadSchema = AuthCredentialsSchema.extend({
  username: z
    .string()
    .trim()
    .min(2, 'Display name must be at least 2 characters.')
    .max(40, 'Display name must be at most 40 characters.')
    .regex(
      /^[a-zA-Z0-9_.-]+$/,
      'Display name may only contain letters, numbers, dots, underscores, or hyphens.',
    ),
});

export type RegistrationPayload = z.infer<typeof RegistrationPayloadSchema>;

export interface AuthSessionUser {
  uid: string;
  email: string;
  displayName: string;
  isDemoSession: boolean;
  getIdToken: () => Promise<string>;
}
