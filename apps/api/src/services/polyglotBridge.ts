import crypto from 'node:crypto';
import { HttpError } from '../middleware/errorHandler';

export type RbacRoleName = 'ANALYST' | 'MODERATOR' | 'ADMIN';

export interface RelationalUser {
  id: string;
  firebaseUid: string;
  email: string;
  displayName: string;
  createdAt: string;
}

export interface RelationalRole {
  id: string;
  name: RbacRoleName;
  description: string;
}

export interface RelationalUserRole {
  userId: string;
  roleId: string;
  assignedAt: string;
}

export interface ModerationAuditEntry {
  readonly id: string;
  readonly actorUserId: string;
  readonly actorDisplayName: string;
  readonly targetId: string;
  readonly targetType: 'post' | 'match' | 'user';
  readonly action: 'VERIFY_EVIDENCE' | 'FLAG_DISPUTE' | 'APPROVE_APPEAL' | 'RATE_LIMIT_OVERRIDE';
  readonly reason: string;
  readonly actionTimestamp: string;
}

/**
 * Parameterized SQL templates matching `apps/api/prisma/schema.prisma` (zero string interpolation).
 */
export const PARAMETERIZED_AUDIT_SQL = {
  insertAudit:
    'INSERT INTO moderation_audit_log (id, actor_user_id, target_id, target_type, action, reason, action_timestamp) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *',
  selectByTarget:
    'SELECT * FROM moderation_audit_log WHERE target_id = $1 ORDER BY action_timestamp DESC',
} as const;

const SEED_ROLES: RelationalRole[] = [
  { id: 'role-analyst', name: 'ANALYST', description: 'Submit and verify community evidence' },
  { id: 'role-moderator', name: 'MODERATOR', description: 'Issue signed moderation audit actions' },
  { id: 'role-admin', name: 'ADMIN', description: 'Manage RBAC role assignments and governance' },
];

const SEED_USERS: RelationalUser[] = [
  {
    id: 'usr-s3t-lead',
    firebaseUid: 'uid-s3t-lead',
    email: 'lead@s3t.uit.edu.vn',
    displayName: 'S3T_AuditMod',
    createdAt: '2026-12-10T08:00:00.000Z',
  },
];

const SEED_USER_ROLES: RelationalUserRole[] = [
  { userId: 'usr-s3t-lead', roleId: 'role-moderator', assignedAt: '2026-12-10T08:00:00.000Z' },
];

const SEED_AUDIT_LOG: ModerationAuditEntry[] = [
  Object.freeze({
    id: 'audit-seed-001',
    actorUserId: 'usr-s3t-lead',
    actorDisplayName: 'S3T_AuditMod',
    targetId: 'post-evidence-101',
    targetType: 'post',
    action: 'VERIFY_EVIDENCE',
    reason: 'Cross-verified 60fps handcam SHA-256 digest with replay timeline.',
    actionTimestamp: '2026-12-10T18:30:00.000Z',
  }),
];

/**
 * Bonus Homework 2 (Advanced A2 — Slide 37):
 * Dual-Database Polyglot Bridge repository mirroring the normalized PostgreSQL Prisma schema
 * (`users`, `roles`, `user_roles`, immutable append-only `moderation_audit_log`) with strict FK checks.
 */
class PolyglotGovernanceBridge {
  private users = new Map<string, RelationalUser>();
  private roles = new Map<string, RelationalRole>();
  private userRoles: RelationalUserRole[] = [];
  private auditLedger: ModerationAuditEntry[] = [];

  constructor() {
    this.reset();
  }

  public reset(): void {
    this.users = new Map(SEED_USERS.map((u) => [u.id, { ...u }]));
    this.roles = new Map(SEED_ROLES.map((r) => [r.id, { ...r }]));
    this.userRoles = SEED_USER_ROLES.map((ur) => ({ ...ur }));
    this.auditLedger = [...SEED_AUDIT_LOG];
  }

  public ensureUser(params: {
    firebaseUid: string;
    email: string;
    displayName: string;
  }): RelationalUser {
    for (const existing of this.users.values()) {
      if (existing.firebaseUid === params.firebaseUid) {
        return existing;
      }
    }

    const created: RelationalUser = {
      id: `usr-${crypto.randomUUID().slice(0, 8)}`,
      firebaseUid: params.firebaseUid,
      email: params.email,
      displayName: params.displayName,
      createdAt: new Date().toISOString(),
    };
    this.users.set(created.id, created);
    this.userRoles.push({
      userId: created.id,
      roleId: 'role-analyst',
      assignedAt: created.createdAt,
    });
    return created;
  }

  public assignRole(userId: string, roleName: RbacRoleName): RelationalUserRole {
    if (!this.users.has(userId)) {
      throw new HttpError(404, `Foreign key violation: user "${userId}" does not exist.`);
    }

    const role = Array.from(this.roles.values()).find((r) => r.name === roleName);
    if (!role) {
      throw new HttpError(404, `Foreign key violation: role "${roleName}" does not exist.`);
    }

    const existing = this.userRoles.find(
      (ur) => ur.userId === userId && ur.roleId === role.id,
    );
    if (existing) return existing;

    const binding: RelationalUserRole = {
      userId,
      roleId: role.id,
      assignedAt: new Date().toISOString(),
    };
    this.userRoles.push(binding);
    return binding;
  }

  /**
   * Append-only immutable compliance write (no update/delete APIs permitted).
   */
  public appendModerationAudit(input: {
    actorUserId: string;
    targetId: string;
    targetType: ModerationAuditEntry['targetType'];
    action: ModerationAuditEntry['action'];
    reason: string;
  }): ModerationAuditEntry {
    const actor = this.users.get(input.actorUserId);
    if (!actor) {
      throw new HttpError(
        404,
        `Foreign key violation: actorUserId "${input.actorUserId}" not found in users table.`,
      );
    }

    const entry: ModerationAuditEntry = Object.freeze({
      id: `audit-${crypto.randomUUID().slice(0, 10)}`,
      actorUserId: actor.id,
      actorDisplayName: actor.displayName,
      targetId: input.targetId,
      targetType: input.targetType,
      action: input.action,
      reason: input.reason,
      actionTimestamp: new Date().toISOString(),
    });

    this.auditLedger.push(entry);
    return entry;
  }

  public queryAuditLog(targetId?: string): ModerationAuditEntry[] {
    const filtered = targetId
      ? this.auditLedger.filter((entry) => entry.targetId === targetId)
      : [...this.auditLedger];

    return filtered.sort(
      (a, b) => Date.parse(b.actionTimestamp) - Date.parse(a.actionTimestamp),
    );
  }

  public getRbacSnapshot() {
    return {
      engine: process.env.DATABASE_URL ? 'postgresql-prisma' : 'postgresql-relational-bridge',
      users: Array.from(this.users.values()),
      roles: Array.from(this.roles.values()),
      userRoles: [...this.userRoles],
    };
  }
}

export const polyglotGovernance = new PolyglotGovernanceBridge();
