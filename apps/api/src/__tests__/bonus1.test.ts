import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app';
import { PostSchema } from '../models/Post';
import { clearMemoryPostsForTests } from '../routes/posts';

const DEV_BEARER = 'Bearer dev-token:uid-bonus1:ThangBonus1';

describe('Bonus Homework 1 (Advanced A1) — Concurrent Double-Submit Idempotency', () => {
  beforeEach(() => {
    clearMemoryPostsForTests();
  });

  it('declares sparse unique clientRequestId field on Mongoose 8 PostSchema', () => {
    const pathOptions = PostSchema.path('clientRequestId')?.options as
      | { unique?: boolean; sparse?: boolean }
      | undefined;
    expect(pathOptions?.unique).toBe(true);
    expect(pathOptions?.sparse).toBe(true);
  });

  it('prevents duplicate DB rows under simultaneous double-submit bursts and returns cached HTTP 200', async () => {
    const app = createApp();
    const payload = {
      caption: 'Double-submit burst test under flaky mobile network.',
      mediaUrl: 'https://cdn.example.com/evidence/race-test.png',
      matchTag: 'Round 5 • Sanhok',
      clientRequestId: 'burst-uuid-0001',
    };

    const [first, second] = await Promise.all([
      request(app).post('/api/v2/posts').set('Authorization', DEV_BEARER).send(payload),
      request(app).post('/api/v2/posts').set('Authorization', DEV_BEARER).send(payload),
    ]);

    expect([first.status, second.status].sort()).toEqual([200, 201]);
    expect(first.body._id).toBe(second.body._id);

    const listRes = await request(app).get('/api/v2/posts');
    expect(listRes.status).toBe(200);
    expect(listRes.body).toHaveLength(1);
  });
});
