import crypto from 'node:crypto';
import express, { Router, type Request, type Response } from 'express';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { z } from 'zod';
import { verifyFirebaseToken } from '../middleware/auth';
import { HttpError } from '../middleware/errorHandler';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_MEDIA_BYTES,
  avatarMemoryUpload,
  detectImageMimeFromMagicBytes,
  verifyUploadedMagicBytes,
} from '../middleware/magicByteUpload';

const PRESIGN_TTL_SECONDS = 120; // Strictly <= 300s per Lab 6 Security Guardrails (Slide 11 & 25)

export const SignRequestSchema = z.object({
  mimeType: z.enum(ALLOWED_IMAGE_MIME_TYPES),
  size: z
    .number()
    .int()
    .positive('File size must be positive.')
    .max(MAX_MEDIA_BYTES, 'File exceeds 5MB maximum limit.'),
});

interface LocalStoredObject {
  contentType: string;
  buffer: Buffer;
}

const localObjectStore = new Map<string, LocalStoredObject>();
const localSigningSecret = crypto.randomBytes(32).toString('hex');

function getExtensionFromMime(mimeType: z.infer<typeof SignRequestSchema>['mimeType']): string {
  switch (mimeType) {
    case 'image/jpeg':
      return 'jpeg';
    case 'image/png':
      return 'png';
    case 'image/webp':
      return 'webp';
  }
}

function hasR2Configuration(): boolean {
  return Boolean(
    process.env.R2_BUCKET &&
      process.env.R2_ACCESS_KEY_ID &&
      process.env.R2_SECRET_ACCESS_KEY,
  );
}

function createLocalSignature(key: string, exp: number, contentType: string): string {
  return crypto
    .createHmac('sha256', localSigningSecret)
    .update(`${key}|${exp}|${contentType}`)
    .digest('hex');
}

export function createMediaRouter(): Router {
  const router = Router();

  /**
   * POST /api/v2/media/sign (Slides 12 & 25 Code Contract)
   * Authenticated endpoint issuing short-lived (120s) presigned PUT URLs for direct client-to-storage upload.
   */
  router.post('/sign', verifyFirebaseToken, async (req: Request, res: Response) => {
    const { mimeType } = SignRequestSchema.parse(req.body);
    const uid = req.user?.uid;
    if (!uid) {
      throw new HttpError(401, 'Unauthorized: Missing authenticated user.');
    }

    const extension = getExtensionFromMime(mimeType);
    const safeUid = uid.replace(/[^a-zA-Z0-9_-]/g, '');
    const key = `evidence/${safeUid}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${extension}`;

    if (hasR2Configuration()) {
      const s3 = new S3Client({
        region: process.env.R2_REGION ?? 'auto',
        ...(process.env.R2_ENDPOINT ? { endpoint: process.env.R2_ENDPOINT } : {}),
        credentials: {
          accessKeyId: process.env.R2_ACCESS_KEY_ID ?? '',
          secretAccessKey: process.env.R2_SECRET_ACCESS_KEY ?? '',
        },
      });

      const command = new PutObjectCommand({
        Bucket: process.env.R2_BUCKET,
        Key: key,
        ContentType: mimeType,
      });

      const uploadUrl = await getSignedUrl(s3, command, {
        expiresIn: PRESIGN_TTL_SECONDS,
      });
      const cdnBase = (process.env.CDN_BASE_URL ?? 'https://cdn.example.com').replace(
        /\/$/,
        '',
      );
      const publicUrl = `${cdnBase}/${key}`;

      res.json({
        uploadUrl,
        publicUrl,
        key,
        expiresIn: PRESIGN_TTL_SECONDS,
        storageProvider: 'r2-s3',
      });
      return;
    }

    // Local dev/CI signed direct-PUT endpoint preserving exact 3-step presigned PUT contract
    const exp = Math.floor(Date.now() / 1000) + PRESIGN_TTL_SECONDS;
    const sig = createLocalSignature(key, exp, mimeType);
    const protocol = req.protocol || 'http';
    const host = req.get('host') || `localhost:${process.env.PORT ?? '4000'}`;
    const baseUrl = `${protocol}://${host}`;
    const encodedKey = encodeURIComponent(key);

    const uploadUrl = `${baseUrl}/api/v2/media/local-put/${encodedKey}?exp=${exp}&ct=${encodeURIComponent(mimeType)}&sig=${sig}`;
    const publicUrl = `${baseUrl}/api/v2/media/objects/${encodedKey}`;

    res.json({
      uploadUrl,
      publicUrl,
      key,
      expiresIn: PRESIGN_TTL_SECONDS,
      storageProvider: 'local-signed-dev',
    });
  });

  /**
   * Local dev presigned PUT receiver enforcing expiration, HMAC signature, ContentType binding,
   * 5MB ceiling, and binary magic-byte verification.
   */
  router.put(
    '/local-put/:encodedKey',
    express.raw({
      type: [...ALLOWED_IMAGE_MIME_TYPES],
      limit: MAX_MEDIA_BYTES,
    }),
    async (req: Request, res: Response) => {
      const encodedKey = req.params.encodedKey;
      const exp = Number(req.query.exp);
      const expectedCt = String(req.query.ct ?? '');
      const sig = String(req.query.sig ?? '');

      if (typeof encodedKey !== 'string' || !encodedKey || !Number.isFinite(exp) || !expectedCt || !sig) {
        throw new HttpError(400, 'Malformed presigned upload URL.');
      }

      if (Math.floor(Date.now() / 1000) > exp) {
        throw new HttpError(403, 'Presigned upload URL has expired.');
      }

      const key = decodeURIComponent(encodedKey);
      const expectedSig = createLocalSignature(key, exp, expectedCt);
      const sigBuf = Buffer.from(sig, 'utf8');
      const expectedBuf = Buffer.from(expectedSig, 'utf8');
      if (
        sigBuf.length !== expectedBuf.length ||
        !crypto.timingSafeEqual(sigBuf, expectedBuf)
      ) {
        throw new HttpError(403, 'Invalid presigned upload signature.');
      }

      const contentTypeHeader = (req.headers['content-type'] ?? '').split(';')[0]?.trim();
      if (contentTypeHeader !== expectedCt) {
        throw new HttpError(400, 'Content-Type does not match signed policy.');
      }

      const bodyBuffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      if (bodyBuffer.length === 0 || bodyBuffer.length > MAX_MEDIA_BYTES) {
        throw new HttpError(400, 'Invalid binary payload size.');
      }

      const detectedMime = detectImageMimeFromMagicBytes(bodyBuffer);
      if (!detectedMime || detectedMime !== expectedCt) {
        throw new HttpError(400, 'Binary magic-byte validation failed for uploaded image.');
      }

      localObjectStore.set(key, {
        contentType: detectedMime,
        buffer: bodyBuffer,
      });

      res.status(200).json({ ok: true, key, bytes: bodyBuffer.length });
    },
  );

  /**
   * Serves locally uploaded dev images with strict `X-Content-Type-Options: nosniff`.
   */
  router.get('/objects/:encodedKey', (req: Request, res: Response) => {
    const encodedKey = req.params.encodedKey;
    if (typeof encodedKey !== 'string' || !encodedKey) {
      throw new HttpError(404, 'Media object not found.');
    }
    const key = decodeURIComponent(encodedKey);
    const stored = localObjectStore.get(key);
    if (!stored) {
      throw new HttpError(404, 'Media object not found.');
    }

    res.setHeader('Content-Type', stored.contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.send(stored.buffer);
  });

  /**
   * POST /api/v2/media/avatar (Exercise 1.2 — Slide 11):
   * Small avatar proxy route hardened with Multer >= 2.3.0 (v2.5.0) memoryStorage,
   * 5MB cap, synchronous MIME allowlist, and binary magic-byte header verification.
   */
  router.post(
    '/avatar',
    verifyFirebaseToken,
    avatarMemoryUpload.single('avatar'),
    verifyUploadedMagicBytes,
    async (req: Request, res: Response) => {
      const file = req.file;
      const uid = req.user?.uid ?? 'anonymous';
      if (!file) {
        throw new HttpError(400, 'Missing avatar image.');
      }

      const ext = getExtensionFromMime(
        file.mimetype as z.infer<typeof SignRequestSchema>['mimeType'],
      );
      const key = `avatars/${uid.replace(/[^a-zA-Z0-9_-]/g, '')}/${Date.now()}.${ext}`;
      localObjectStore.set(key, {
        contentType: file.mimetype,
        buffer: file.buffer,
      });

      const protocol = req.protocol || 'http';
      const host = req.get('host') || `localhost:${process.env.PORT ?? '4000'}`;
      const avatarUrl = `${protocol}://${host}/api/v2/media/objects/${encodeURIComponent(key)}`;

      res.status(201).json({
        avatarUrl,
        mimeType: file.mimetype,
        bytes: file.size,
      });
    },
  );

  return router;
}

export function clearLocalMediaStoreForTests(): void {
  localObjectStore.clear();
}
