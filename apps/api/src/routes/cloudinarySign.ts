import crypto from 'node:crypto';
import { v2 as cloudinary } from 'cloudinary';
import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { verifyFirebaseToken } from '../middleware/auth';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_MEDIA_BYTES,
} from '../middleware/magicByteUpload';

const CLOUDINARY_TTL_SECONDS = 3600; // Strict 1-hour ephemeral TTL (Slide 30)
const DEFAULT_FOLDER = 'evidence-feed';

export const CloudinarySignRequestSchema = z
  .object({
    folder: z
      .string()
      .trim()
      .regex(/^[a-zA-Z0-9/_-]{1,64}$/, 'Invalid Cloudinary folder name.')
      .optional(),
    mimeType: z.enum(ALLOWED_IMAGE_MIME_TYPES).optional(),
    size: z
      .number()
      .int()
      .positive('File size must be positive.')
      .max(MAX_MEDIA_BYTES, 'File exceeds 5MB maximum limit.')
      .optional(),
  })
  .optional();

const ephemeralDevSecret = crypto.randomBytes(32).toString('hex');

function hasCloudinaryConfig(): boolean {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET,
  );
}

/**
 * Homework 1 Code Contract (Slide 30 — `server/routes/cloudinarySign.ts`):
 * Zero-trust Firebase Bearer Token guard + 1-hour ephemeral Cloudinary signed upload parameters.
 * `CLOUDINARY_API_SECRET` resides strictly on the server and is never returned to the browser.
 */
export function createCloudinarySignRouter(): Router {
  const router = Router();

  router.post('/sign-cloudinary', verifyFirebaseToken, (req: Request, res: Response) => {
    const parsed = CloudinarySignRequestSchema.parse(req.body ?? {});
    const timestamp = Math.round(Date.now() / 1000);
    const folder = parsed?.folder ?? DEFAULT_FOLDER;
    const configured = hasCloudinaryConfig();

    const signingSecret = configured
      ? (process.env.CLOUDINARY_API_SECRET as string)
      : ephemeralDevSecret;

    const signature = cloudinary.utils.api_sign_request(
      { timestamp, folder },
      signingSecret,
    );

    res.json({
      signature,
      timestamp,
      folder,
      apiKey: configured ? process.env.CLOUDINARY_API_KEY : 'dev-cloudinary-public-key',
      cloudName: configured ? process.env.CLOUDINARY_CLOUD_NAME : 'dev-evidence-cloud',
      ttl: CLOUDINARY_TTL_SECONDS,
      expiresAt: timestamp + CLOUDINARY_TTL_SECONDS,
      storageProvider: configured ? 'cloudinary' : 'cloudinary-dev-fallback',
    });
  });

  return router;
}
