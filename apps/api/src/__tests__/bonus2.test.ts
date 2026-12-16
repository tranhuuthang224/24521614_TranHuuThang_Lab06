import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app';
import { defaultMediaRateLimitStore } from '../middleware/rateLimit';
import { polyglotGovernance } from '../services/polyglotBridge';

const THIS_DIR = path.dirname(fileURLToPath(import.meta.url));
const DEV_BEARER = 'Bearer dev-token:uid-mod-01:ThangMod';

describe('Bonus Homework 2 (Advanced A2) — Polyglot PostgreSQL/MongoDB Bridge & Sliding-Window Rate Limit', () => {
  beforeEach(() => {
    polyglotGovernance.reset();
    defaultMediaRateLimitStore.reset();
  });

  it('defines normalized Prisma PostgreSQL schema & immutable SQL migration with composite (target_id, action_timestamp) index', async () => {
    const prismaSchema = await fs.readFile(
      path.resolve(THIS_DIR, '../../prisma/schema.prisma'),
      'utf8',
    );
    expect(prismaSchema).toContain('provider = "postgresql"');
    expect(prismaSchema).toContain('@@map("users")');
    expect(prismaSchema).toContain('@@map("roles")');
    expect(prismaSchema).toContain('@@map("user_roles")');
    expect(prismaSchema).toContain('@@index([targetId, actionTimestamp])');

    const migrationSql = await fs.readFile(
      path.resolve(THIS_DIR, '../../prisma/migrations/0001_init_polyglot_rbac/migration.sql'),
      'utf8',
    );
    expect(migrationSql).toContain('ON moderation_audit_log (target_id, action_timestamp DESC)');
    expect(migrationSql).toContain('BEFORE UPDATE OR DELETE ON moderation_audit_log');
  });

  it('enforces RBAC foreign keys and append-only immutability on /api/v2/governance/audit', async () => {
    const app = createApp();

    // Missing FK user must return 404
    const badFk = await request(app)
      .post('/api/v2/governance/roles/assign')
      .set('Authorization', DEV_BEARER)
      .send({ userId: 'usr-does-not-exist', roleName: 'MODERATOR' });
    expect(badFk.status).toBe(404);

    // Valid append-only compliance insert
    const created = await request(app)
      .post('/api/v2/governance/audit')
      .set('Authorization', DEV_BEARER)
      .send({
        targetId: 'post-evidence-102',
        targetType: 'post',
        action: 'VERIFY_EVIDENCE',
        reason: 'Confirmed spectator interpolation offset in raw replay file.',
      });
    expect(created.status).toBe(201);
    expect(created.body.targetId).toBe('post-evidence-102');

    // Query by targetId
    const queried = await request(app).get('/api/v2/governance/audit?targetId=post-evidence-102');
    expect(queried.status).toBe(200);
    expect(queried.body.immutable).toBe(true);
    expect(queried.body.entries).toHaveLength(1);

    // Destructive DELETE/PATCH must be rejected with HTTP 405 Method Not Allowed
    const deleted = await request(app).delete(`/api/v2/governance/audit/${created.body.id}`);
    expect(deleted.status).toBe(405);
  });

  it('enforces atomic sliding-window INCR/EXPIRE rate limit returning HTTP 429 on signing abuse', async () => {
    const app = createApp({
      mediaRateLimit: { maxRequests: 2, windowSeconds: 60 },
    });

    const req1 = await request(app)
      .post('/api/v2/media/sign')
      .set('Authorization', DEV_BEARER)
      .send({ mimeType: 'image/png', size: 1024 });
    expect(req1.status).toBe(200);
    expect(req1.headers['x-ratelimit-remaining']).toBe('1');

    const req2 = await request(app)
      .post('/api/v2/media/sign')
      .set('Authorization', DEV_BEARER)
      .send({ mimeType: 'image/png', size: 1024 });
    expect(req2.status).toBe(200);
    expect(req2.headers['x-ratelimit-remaining']).toBe('0');

    const req3 = await request(app)
      .post('/api/v2/media/sign')
      .set('Authorization', DEV_BEARER)
      .send({ mimeType: 'image/png', size: 1024 });
    expect(req3.status).toBe(429);
    expect(Number(req3.headers['retry-after'])).toBeGreaterThan(0);
  });
});
