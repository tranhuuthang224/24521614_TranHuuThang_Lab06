import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app';
import { clearMemoryPostsForTests } from '../routes/posts';

const DEV_BEARER = 'Bearer dev-token:uid-hw1-01:ThangHW1';

describe('Homework 1 — Signed Cloudinary Endpoint, Ephemeral TTL & Idempotent Posts', () => {
  beforeEach(() => {
    clearMemoryPostsForTests();
  });

  it('rejects unauthenticated requests to /api/v2/media/sign-cloudinary with HTTP 401', async () => {
    const app = createApp();
    const res = await request(app).post('/api/v2/media/sign-cloudinary').send({});
    expect(res.status).toBe(401);
  });

  it('issues 1-hour ephemeral Cloudinary signature (ttl: 3600) without leaking API secrets', async () => {
    const app = createApp();
    const res = await request(app)
      .post('/api/v2/media/sign-cloudinary')
      .set('Authorization', DEV_BEARER)
      .send({ folder: 'evidence-feed', mimeType: 'image/png', size: 2048 });

    expect(res.status).toBe(200);
    expect(typeof res.body.signature).toBe('string');
    expect((res.body.signature as string).length).toBeGreaterThanOrEqual(32);
    expect(res.body.folder).toBe('evidence-feed');
    expect(res.body.ttl).toBe(3600);
    expect(res.body.expiresAt - res.body.timestamp).toBe(3600);
    expect(res.body.apiSecret).toBeUndefined();
  });

  it('rejects oversized >5MB or invalid MIME Cloudinary signing requests with HTTP 400', async () => {
    const app = createApp();
    const res = await request(app)
      .post('/api/v2/media/sign-cloudinary')
      .set('Authorization', DEV_BEARER)
      .send({ mimeType: 'image/png', size: 6 * 1024 * 1024 });
    expect(res.status).toBe(400);
  });

  it('enforces idempotency on clientRequestId and supports atomic engagement PATCH', async () => {
    const app = createApp();
    const payload = {
      caption: 'Idempotent HW1 evidence post verification.',
      mediaUrl: 'https://res.cloudinary.com/demo/image/upload/v1/evidence-feed/sample.png',
      matchTag: 'Round 4 • Erangel',
      clientRequestId: 'req-hw1-unique-001',
    };

    const first = await request(app)
      .post('/api/v2/posts')
      .set('Authorization', DEV_BEARER)
      .send(payload);
    expect(first.status).toBe(201);

    const replay = await request(app)
      .post('/api/v2/posts')
      .set('Authorization', DEV_BEARER)
      .send(payload);
    expect(replay.status).toBe(200);
    expect(replay.body._id).toBe(first.body._id);

    const engageUnauth = await request(app)
      .patch(`/api/v2/posts/${first.body._id}/engage`)
      .send({ action: 'verify' });
    expect(engageUnauth.status).toBe(401);

    const engageAuth = await request(app)
      .patch(`/api/v2/posts/${first.body._id}/engage`)
      .set('Authorization', DEV_BEARER)
      .send({ action: 'verify' });
    expect(engageAuth.status).toBe(200);
    expect(engageAuth.body.verifiedCount).toBe(1);
  });
});
