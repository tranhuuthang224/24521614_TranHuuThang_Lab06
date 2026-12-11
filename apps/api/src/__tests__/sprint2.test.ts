import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app';
import { PostSchema } from '../models/Post';
import { clearLocalMediaStoreForTests } from '../routes/media';
import { clearMemoryPostsForTests } from '../routes/posts';

// Minimal valid 1x1 PNG binary with true 89 50 4E 47 0D 0A 1A 0A magic bytes
const VALID_PNG_BUFFER = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,
  0xde, 0x00, 0x00, 0x00, 0x0c, 0x49, 0x44, 0x41,
  0x54, 0x08, 0xd7, 0x63, 0xf8, 0xcf, 0xc0, 0x00,
  0x00, 0x03, 0x01, 0x01, 0x00, 0x18, 0xdd, 0x8d,
  0xb0, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e,
  0x44, 0xae, 0x42, 0x60, 0x82,
]);

const DEV_BEARER = 'Bearer dev-token:uid-analyst-01:ThangS3T';

describe('Sprint 2 — Exercises 1.1 & 1.2 Signed Direct Media Upload & Express 5 Security', () => {
  beforeEach(() => {
    clearLocalMediaStoreForTests();
    clearMemoryPostsForTests();
  });

  it('defines Mongoose 8 PostSchema with timestamps and descending createdAt index', () => {
    expect(PostSchema.get('timestamps')).toBe(true);
    const indexes = PostSchema.indexes();
    const hasCreatedAtDesc = indexes.some(([fields]) => fields.createdAt === -1);
    expect(hasCreatedAtDesc).toBe(true);
  });

  it('rejects unauthenticated requests to /api/v2/media/sign and POST /api/v2/posts with HTTP 401', async () => {
    const app = createApp();

    const signRes = await request(app)
      .post('/api/v2/media/sign')
      .send({ mimeType: 'image/png', size: 1024 });
    expect(signRes.status).toBe(401);

    const postRes = await request(app).post('/api/v2/posts').send({
      caption: 'Unauthorized evidence attempt',
      mediaUrl: 'https://cdn.example.com/evidence/1.png',
    });
    expect(postRes.status).toBe(401);
  });

  it('rejects oversized (>5MB) and unsupported MIME payloads with HTTP 400 Bad Request', async () => {
    const app = createApp();

    const oversized = await request(app)
      .post('/api/v2/media/sign')
      .set('Authorization', DEV_BEARER)
      .send({ mimeType: 'image/png', size: 5 * 1024 * 1024 + 1 });
    expect(oversized.status).toBe(400);

    const badMime = await request(app)
      .post('/api/v2/media/sign')
      .set('Authorization', DEV_BEARER)
      .send({ mimeType: 'image/svg+xml', size: 2048 });
    expect(badMime.status).toBe(400);
  });

  it('completes the full 3-step direct signed upload pipeline (sign -> direct PUT -> persist post)', async () => {
    const app = createApp();

    // Step 1: Request short-lived presigned URL
    const signRes = await request(app)
      .post('/api/v2/media/sign')
      .set('Authorization', DEV_BEARER)
      .send({ mimeType: 'image/png', size: VALID_PNG_BUFFER.length });

    expect(signRes.status).toBe(200);
    expect(signRes.body.expiresIn).toBeLessThanOrEqual(300);
    expect(typeof signRes.body.uploadUrl).toBe('string');
    expect(typeof signRes.body.publicUrl).toBe('string');

    // Step 2: Direct PUT binary upload to signed URL
    const uploadPath = new URL(signRes.body.uploadUrl as string);
    const putRes = await request(app)
      .put(`${uploadPath.pathname}${uploadPath.search}`)
      .set('Content-Type', 'image/png')
      .send(VALID_PNG_BUFFER);
    expect(putRes.status).toBe(200);

    // Step 3: Commit lightweight JSON metadata + CDN URL into MongoDB/posts API
    const createRes = await request(app)
      .post('/api/v2/posts')
      .set('Authorization', DEV_BEARER)
      .send({
        caption: 'Signed direct upload handcam evidence verified.',
        mediaUrl: signRes.body.publicUrl,
        matchTag: 'Round 4 • Erangel',
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.authorUid).toBe('uid-analyst-01');
    expect(createRes.body.mediaUrl).toBe(signRes.body.publicUrl);

    const listRes = await request(app).get('/api/v2/posts');
    expect(listRes.status).toBe(200);
    expect(Array.isArray(listRes.body)).toBe(true);
    expect(listRes.body).toHaveLength(1);
    expect(listRes.body[0].caption).toBe(
      'Signed direct upload handcam evidence verified.',
    );
  });

  it('blocks spoofed executables masquerading as JPEG via Multer v2.5 + binary magic-byte sniffing', async () => {
    const app = createApp();
    const fakeExeAsJpg = Buffer.from('MZ\x90\x00<html><script>alert(1)</script></html>');

    const rejected = await request(app)
      .post('/api/v2/media/avatar')
      .set('Authorization', DEV_BEARER)
      .attach('avatar', fakeExeAsJpg, {
        filename: 'spoofed.jpg',
        contentType: 'image/jpeg',
      });

    expect(rejected.status).toBe(400);
    expect(String(rejected.body.error)).toMatch(/magic-byte/i);

    const accepted = await request(app)
      .post('/api/v2/media/avatar')
      .set('Authorization', DEV_BEARER)
      .attach('avatar', VALID_PNG_BUFFER, {
        filename: 'verified-avatar.png',
        contentType: 'image/png',
      });

    expect(accepted.status).toBe(201);
    expect(accepted.body.mimeType).toBe('image/png');
  });
});
