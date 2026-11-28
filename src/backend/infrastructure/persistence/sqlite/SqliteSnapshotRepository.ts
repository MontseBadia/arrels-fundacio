import type Database from 'better-sqlite3';
import crypto from 'node:crypto';
import type {
  CreateSnapshotInput,
  SnapshotRepository,
} from '@/backend/catalog/domain/ports/SnapshotRepository';
import type { Center, FieldDiff, RevisionSource, Snapshot } from '@/backend/catalog/domain/types';

interface SnapshotRow {
  id: string;
  center_id: string;
  version_number: number;
  published_json: string;
  source: RevisionSource;
  diff_summary_json: string;
  published_by: string;
  published_at: string;
}

function mapSnapshotRow(row: SnapshotRow): Snapshot {
  return {
    id: row.id,
    centerId: row.center_id,
    versionNumber: row.version_number,
    published: JSON.parse(row.published_json) as Center,
    source: row.source,
    diffSummary: JSON.parse(row.diff_summary_json || '[]') as FieldDiff[],
    publishedBy: row.published_by,
    publishedAt: row.published_at,
  };
}

export class SqliteSnapshotRepository implements SnapshotRepository {
  constructor(private readonly db: Database.Database) {}

  listByCenterId(centerId: string): Snapshot[] {
    const rows = this.db
      .prepare(`SELECT * FROM snapshots WHERE center_id = ? ORDER BY version_number DESC`)
      .all(centerId) as SnapshotRow[];
    return rows.map(mapSnapshotRow);
  }

  createNextVersion(input: CreateSnapshotInput): Snapshot {
    const row = this.db
      .prepare(`SELECT COALESCE(MAX(version_number), 0) as max_v FROM snapshots WHERE center_id = ?`)
      .get(input.centerId) as { max_v: number };
    const nextVersion = row.max_v + 1;
    const id = input.id ?? `snap-${crypto.randomUUID()}`;

    this.db
      .prepare(
        `INSERT INTO snapshots
         (id, center_id, version_number, published_json, source, diff_summary_json, published_by, published_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        input.centerId,
        nextVersion,
        JSON.stringify(input.published),
        input.source,
        JSON.stringify(input.diffSummary),
        input.publishedBy,
        input.publishedAt
      );

    const saved = this.db.prepare(`SELECT * FROM snapshots WHERE id = ?`).get(id) as SnapshotRow;
    return mapSnapshotRow(saved);
  }
}
