import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { verifyFirebaseToken } from '../middleware/auth';
import { HttpError } from '../middleware/errorHandler';
import { polyglotGovernance } from '../services/polyglotBridge';

const AssignRoleSchema = z.object({
  userId: z.string().min(1),
  roleName: z.enum(['ANALYST', 'MODERATOR', 'ADMIN']),
});

const AppendAuditSchema = z.object({
  targetId: z.string().trim().min(1, 'targetId is required.'),
  targetType: z.enum(['post', 'match', 'user']).default('post'),
  action: z.enum([
    'VERIFY_EVIDENCE',
    'FLAG_DISPUTE',
    'APPROVE_APPEAL',
    'RATE_LIMIT_OVERRIDE',
  ]),
  reason: z
    .string()
    .trim()
    .min(5, 'Audit reason must be at least 5 characters.')
    .max(500),
});

/**
 * Bonus Homework 2 (Advanced A2 — Slide 37):
 * Express 5 Governance & Compliance Router backed by the PostgreSQL Polyglot Bridge.
 */
export function createGovernanceRouter(): Router {
  const router = Router();

  router.get('/rbac', (_req: Request, res: Response) => {
    res.json(polyglotGovernance.getRbacSnapshot());
  });

  router.post('/roles/assign', verifyFirebaseToken, (req: Request, res: Response) => {
    const parsed = AssignRoleSchema.parse(req.body);
    const assigned = polyglotGovernance.assignRole(parsed.userId, parsed.roleName);
    res.status(201).json(assigned);
  });

  router.get('/audit', (req: Request, res: Response) => {
    const targetId = typeof req.query.targetId === 'string' ? req.query.targetId : undefined;
    res.json({
      immutable: true,
      compositeIndex: ['target_id', 'action_timestamp'],
      entries: polyglotGovernance.queryAuditLog(targetId),
    });
  });

  router.post('/audit', verifyFirebaseToken, (req: Request, res: Response) => {
    const parsed = AppendAuditSchema.parse(req.body);
    const authUser = req.user;
    if (!authUser) {
      throw new HttpError(401, 'Unauthorized');
    }

    const dbUser = polyglotGovernance.ensureUser({
      firebaseUid: authUser.uid,
      email: authUser.email,
      displayName: authUser.displayName,
    });

    const entry = polyglotGovernance.appendModerationAudit({
      actorUserId: dbUser.id,
      targetId: parsed.targetId,
      targetType: parsed.targetType,
      action: parsed.action,
      reason: parsed.reason,
    });

    res.status(201).json(entry);
  });

  // Explicitly block destructive mutations on the append-only compliance ledger
  router.all('/audit/:id', (_req: Request, res: Response) => {
    res.status(405).json({
      error: 'Method Not Allowed: moderation_audit_log is an immutable append-only ledger.',
    });
  });

  return router;
}
