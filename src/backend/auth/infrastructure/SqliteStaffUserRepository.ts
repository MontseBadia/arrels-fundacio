import type Database from 'better-sqlite3';
import type { StaffUser } from '../domain/StaffUser';
import type { StaffUserRepository } from '../domain/ports/StaffUserRepository';

interface StaffUserRow {
  id: string;
  email: string;
  name: string;
  password_hash: string;
  role: string;
  created_at: string;
}

function mapStaffUserRow(row: StaffUserRow): StaffUser {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    passwordHash: row.password_hash,
    role: row.role,
    createdAt: row.created_at,
  };
}

export class SqliteStaffUserRepository implements StaffUserRepository {
  constructor(private readonly db: Database.Database) {}

  findByEmail(email: string): StaffUser | null {
    const row = this.db
      .prepare(`SELECT * FROM staff_users WHERE LOWER(email) = LOWER(?)`)
      .get(email.trim()) as StaffUserRow | undefined;
    return row ? mapStaffUserRow(row) : null;
  }

  findById(id: string): StaffUser | null {
    const row = this.db
      .prepare(`SELECT * FROM staff_users WHERE id = ?`)
      .get(id) as StaffUserRow | undefined;
    return row ? mapStaffUserRow(row) : null;
  }
}
