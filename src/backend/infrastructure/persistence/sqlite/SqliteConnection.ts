import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { ensureSqliteSchema } from './SqliteSchema';

let cachedDb: Database.Database | null = null;
let cachedPath: string | null = null;

export function resolveDatabasePath(): string {
  return process.env.DATABASE_PATH || path.join(process.cwd(), 'data', 'arrels.sqlite');
}

export function getSqliteDb(explicitPath?: string): Database.Database {
  const targetPath = explicitPath ?? resolveDatabasePath();

  if (cachedDb && cachedPath === targetPath) {
    return cachedDb;
  }

  if (cachedDb) {
    cachedDb.close();
    cachedDb = null;
    cachedPath = null;
  }

  if (targetPath !== ':memory:') {
    const dir = path.dirname(targetPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  const db = new Database(targetPath);
  if (targetPath !== ':memory:') {
    db.pragma('journal_mode = WAL');
  }
  db.pragma('foreign_keys = ON');
  ensureSqliteSchema(db);

  cachedDb = db;
  cachedPath = targetPath;
  return db;
}

export function closeSqliteDb(): void {
  if (cachedDb) {
    cachedDb.close();
    cachedDb = null;
    cachedPath = null;
  }
}

export function createIsolatedMemoryDb(): Database.Database {
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  ensureSqliteSchema(db);
  return db;
}
