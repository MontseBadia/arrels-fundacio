import type Database from 'better-sqlite3';
import crypto from 'node:crypto';

export function hashScryptPassword(password: string, salt?: string): string {
  const usedSalt = salt ?? crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, usedSalt, 64).toString('hex');
  return `${usedSalt}:${derived}`;
}

export function ensureSqliteSchema(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS staff_users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'editor',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS centers (
      id TEXT PRIMARY KEY,
      status TEXT NOT NULL CHECK (status IN ('active', 'inactive', 'draft_only')),
      district TEXT NOT NULL,
      social_services_block TEXT NOT NULL DEFAULT 'none' CHECK (social_services_block IN ('SIS', 'SAIER', 'CUESB', 'none')),
      published_json TEXT,
      internal_json TEXT NOT NULL DEFAULT '{}',
      external_edit_token TEXT UNIQUE,
      last_reviewed_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS revisions (
      id TEXT PRIMARY KEY,
      center_id TEXT REFERENCES centers(id) ON DELETE SET NULL,
      status TEXT NOT NULL CHECK (status IN ('draft', 'pending_review', 'approved', 'rejected')),
      source TEXT NOT NULL CHECK (source IN ('internal', 'external_form', 'excel_import')),
      payload_json TEXT NOT NULL,
      diff_json TEXT NOT NULL DEFAULT '[]',
      diff_score INTEGER NOT NULL DEFAULT 0,
      is_new_center INTEGER NOT NULL DEFAULT 0,
      review_note TEXT,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      reviewed_by TEXT,
      reviewed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS snapshots (
      id TEXT PRIMARY KEY,
      center_id TEXT NOT NULL REFERENCES centers(id) ON DELETE CASCADE,
      version_number INTEGER NOT NULL,
      published_json TEXT NOT NULL,
      source TEXT NOT NULL,
      diff_summary_json TEXT NOT NULL DEFAULT '[]',
      published_by TEXT NOT NULL,
      published_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_centers_status ON centers(status);
    CREATE INDEX IF NOT EXISTS idx_centers_district ON centers(district);
    CREATE INDEX IF NOT EXISTS idx_revisions_status_diff ON revisions(status, diff_score DESC, created_at ASC);
    CREATE INDEX IF NOT EXISTS idx_snapshots_center ON snapshots(center_id, version_number DESC);
  `);

  const countRow = db.prepare('SELECT COUNT(*) as cnt FROM staff_users').get() as { cnt: number };
  if (countRow.cnt === 0) {
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO staff_users (id, email, name, password_hash, role, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(
      'staff-admin-1',
      'admin@arrelsfundacio.org',
      'Equipo Arrels',
      hashScryptPassword('arrels2026'),
      'admin',
      now
    );
  }
}
