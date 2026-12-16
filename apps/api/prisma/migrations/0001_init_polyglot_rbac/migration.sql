-- Bonus Homework 2 (Advanced A2 — Slide 37)
-- Normalized PostgreSQL RBAC tables + Immutable Append-Only Moderation Audit Ledger

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  firebase_uid TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS roles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_roles (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_id TEXT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, role_id)
);

CREATE INDEX IF NOT EXISTS idx_user_roles_role_id ON user_roles (role_id);

CREATE TABLE IF NOT EXISTS moderation_audit_log (
  id TEXT PRIMARY KEY,
  actor_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  target_id TEXT NOT NULL,
  target_type TEXT NOT NULL,
  action TEXT NOT NULL,
  reason TEXT NOT NULL,
  metadata_json JSONB,
  action_timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Composite index mandated by Slide 37 for rapid compliance querying
CREATE INDEX IF NOT EXISTS idx_moderation_audit_target_time
  ON moderation_audit_log (target_id, action_timestamp DESC);

-- Enforce database-level append-only immutability on moderation_audit_log
CREATE OR REPLACE FUNCTION reject_moderation_audit_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'moderation_audit_log is an immutable append-only compliance ledger';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_moderation_audit_immutable ON moderation_audit_log;
CREATE TRIGGER trg_moderation_audit_immutable
  BEFORE UPDATE OR DELETE ON moderation_audit_log
  FOR EACH ROW EXECUTE FUNCTION reject_moderation_audit_mutation();
