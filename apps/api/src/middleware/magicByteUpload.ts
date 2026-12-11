import type { RequestHandler } from 'express';
import multer from 'multer';
import { HttpError } from './errorHandler';

export const MAX_MEDIA_BYTES = 5 * 1024 * 1024; // 5MB strict ceiling
export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export type AllowedImageMimeType = (typeof ALLOWED_IMAGE_MIME_TYPES)[number];

/**
 * Exercise 1.2 & Challenge A (Slides 11 & 28):
 * Binary magic-byte header inspection preventing executables/scripts/HTML
 * masquerading with spoofed `.jpg`/`.png` extensions or Content-Type headers.
 */
export function detectImageMimeFromMagicBytes(
  buffer: Buffer,
): AllowedImageMimeType | null {
  if (buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WebP: RIFF (0..3) + WEBP (8..11)
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return 'image/webp';
  }

  return null;
}

/**
 * Multer >= 2.3.0 (v2.5.0) mitigating GHSA-qvfw-j98x-7q72.
 * Uses memoryStorage with strict 5MB limit and synchronous MIME allowlist filter.
 */
export const avatarMemoryUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_MEDIA_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (
      ALLOWED_IMAGE_MIME_TYPES.includes(file.mimetype as AllowedImageMimeType)
    ) {
      cb(null, true);
      return;
    }
    cb(
      new HttpError(
        400,
        'Unsupported file MIME type. Allowed: image/jpeg, image/png, image/webp.',
      ),
    );
  },
});

export const verifyUploadedMagicBytes: RequestHandler = (req, _res, next) => {
  const file = req.file;
  if (!file) {
    throw new HttpError(400, 'Missing image file payload.');
  }

  const detectedMime = detectImageMimeFromMagicBytes(file.buffer);
  if (!detectedMime) {
    throw new HttpError(
      400,
      'Invalid binary file signature (magic-byte check failed). Spoofed image rejected.',
    );
  }

  if (detectedMime !== file.mimetype) {
    throw new HttpError(
      400,
      `MIME mismatch: declared ${file.mimetype} but magic bytes indicate ${detectedMime}.`,
    );
  }

  next();
};
