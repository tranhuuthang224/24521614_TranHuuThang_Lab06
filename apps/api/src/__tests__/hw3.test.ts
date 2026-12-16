import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app';
import {
  computeConsecutiveLosingStreak,
  resetManDanStoreForTests,
} from '../routes/mandan';

const DEV_BEARER = 'Bearer dev-token:uid-hw3-fan:ThangHW3';

describe('Homework 3 — Man Dan FC Streak-Edge Regression & Relegation API', () => {
  beforeEach(() => {
    resetManDanStoreForTests();
  });

  it('computes streak edge cases accurately (empty, all losses, draw reset, win reset, re-losing)', () => {
    expect(computeConsecutiveLosingStreak([])).toEqual({ current: 0, longest: 0 });
    expect(
      computeConsecutiveLosingStreak([
        { matchday: 1, result: 'L' },
        { matchday: 2, result: 'L' },
        { matchday: 3, result: 'L' },
      ]),
    ).toEqual({ current: 3, longest: 3 });

    // Draw resets active losing streak to 0 while preserving historical longest streak
    expect(
      computeConsecutiveLosingStreak([
        { matchday: 1, result: 'L' },
        { matchday: 2, result: 'L' },
        { matchday: 3, result: 'D' },
      ]),
    ).toEqual({ current: 0, longest: 2 });

    // Losing again after a Win starts fresh streak at 1
    expect(
      computeConsecutiveLosingStreak([
        { matchday: 1, result: 'L' },
        { matchday: 2, result: 'L' },
        { matchday: 3, result: 'W' },
        { matchday: 4, result: 'L' },
      ]),
    ).toEqual({ current: 1, longest: 2 });
  });

  it('returns seeded Man Dan FC 5-match losing streak and 2nd-from-bottom (19th/20) standings delta', async () => {
    const app = createApp();
    const res = await request(app).get('/api/v2/mandan/tracker');
    expect(res.status).toBe(200);
    expect(res.body.consecutiveLosses).toBe(5);
    expect(res.body.rank).toBe(19);
    expect(res.body.isSecondFromBottom).toBe(true);
    expect(res.body.pointsToSafety).toBe(3);
    expect(res.body.pointsAboveBottom).toBe(2);
  });

  it('extends streak on a Loss and resets consecutiveLosses to 0 on a Win while enforcing 401 auth guard', async () => {
    const app = createApp();

    const unauth = await request(app).post('/api/v2/mandan/matches').send({
      opponent: 'Vung Tau FC',
      venue: 'Away',
      goalsFor: 0,
      goalsAgainst: 2,
    });
    expect(unauth.status).toBe(401);

    // Log another defeat -> streak becomes 6
    const lossRes = await request(app)
      .post('/api/v2/mandan/matches')
      .set('Authorization', DEV_BEARER)
      .send({
        opponent: 'Vung Tau FC',
        venue: 'Away',
        goalsFor: 0,
        goalsAgainst: 2,
      });
    expect(lossRes.status).toBe(201);
    expect(lossRes.body.consecutiveLosses).toBe(6);
    expect(lossRes.body.longestLosingStreak).toBe(6);

    // Log a breakthrough win -> streak resets cleanly to 0 and points jump by +3
    const winRes = await request(app)
      .post('/api/v2/mandan/matches')
      .set('Authorization', DEV_BEARER)
      .send({
        opponent: 'Long An FC',
        venue: 'Home',
        goalsFor: 3,
        goalsAgainst: 1,
      });
    expect(winRes.status).toBe(201);
    expect(winRes.body.consecutiveLosses).toBe(0);
    expect(winRes.body.longestLosingStreak).toBe(6);
    expect(winRes.body.points).toBe(15);
  });

  it('records authenticated post-match fan reaction stories and rejects invalid payloads', async () => {
    const app = createApp();

    const badRes = await request(app)
      .post('/api/v2/mandan/reactions')
      .set('Authorization', DEV_BEARER)
      .send({ mood: 'crisis', matchTag: 'MD 20', message: 'hi' });
    expect(badRes.status).toBe(400);

    const okRes = await request(app)
      .post('/api/v2/mandan/reactions')
      .set('Authorization', DEV_BEARER)
      .send({
        mood: 'hopeful',
        matchTag: 'MD 20 • Home',
        message: 'Huge three points at home — finally snapped the losing streak!',
      });
    expect(okRes.status).toBe(201);
    expect(okRes.body.author).toBe('ThangHW3');
  });
});
