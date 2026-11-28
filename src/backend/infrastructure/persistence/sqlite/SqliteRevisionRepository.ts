import type Database from 'better-sqlite3';
import crypto from 'node:crypto';
import type {
  CreateRevisionInput,
  RevisionRepository,
} from '@/backend/catalog/domain/ports/RevisionRepository';
import type {
  FieldDiff,
  Revision,
  RevisionPayload,
  RevisionSource,
  RevisionStatus,
} from '@/backend/catalog/domain/types';

interface RevisionRow {
  id: string;
  center_id: string | null;
  status: RevisionStatus;
  source: RevisionSource;
  payload_json: string;
  diff_json: string;
  diff_score: number;
  is_new_center: number;
  review_note: string | null;
  created_by: string;
  created_at: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
}

function mapRevisionRow(row: RevisionRow): Revision {
  return {
    id: row.id,
    centerId: row.center_id,
    status: row.status,
    source: row.source,
    payload: JSON.parse(row.payload_json) as RevisionPayload,
    diffs: JSON.parse(row.diff_json || '[]') as FieldDiff[],
    diffScore: row.diff_score,
    isNewCenter: Boolean(row.is_new_center),
    reviewNote: row.review_note,
    createdBy: row.created_by,
    createdAt: row.created_at,
    reviewedBy: row.reviewed_by,
    reviewedAt: row.reviewed_at,
  };
}

export class SqliteRevisionRepository implements RevisionRepository {
  constructor(private readonly db: Database.Database) {}

  list(status?: RevisionStatus): Revision[] {
    const rows = status
      ? (this.db
          .prepare(
            `SELECT * FROM revisions
             WHERE status = ?
             ORDER BY diff_score DESC, created_at ASC`
          )
          .all(status) as RevisionRow[])
      : (this.db
          .prepare(
            `SELECT * FROM revisions
             ORDER BY
               CASE status WHEN 'pending_review' THEN 0 WHEN 'draft' THEN 1 WHEN 'approved' THEN 2 ELSE 3 END,
               diff_score DESC,
               created_at ASC`
          )
          .all() as RevisionRow[]);
    return rows.map(mapRevisionRow);
  }

  findById(id: string): Revision | null {
    const row = this.db.prepare(`SELECT * FROM revisions WHERE id = ?`).get(id) as RevisionRow | undefined;
    return row ? mapRevisionRow(row) : null;
  }

  create(input: CreateRevisionInput): Revision {
    const id = input.id ?? `rev-${crypto.randomUUID()}`;
    const createdAt = input.createdAt ?? new Date().toISOString();

    this.db
      .prepare(
        `INSERT OR REPLACE INTO revisions
         (id, center_id, status, source, payload_json, diff_json, diff_score, is_new_center, review_note, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        input.centerId,
        input.status,
        input.source,
        JSON.stringify(input.payload),
        JSON.stringify(input.diffs),
        input.diffScore,
        input.isNewCenter ? 1 : 0,
        input.reviewNote ?? null,
        input.createdBy,
        createdAt
      );

    return this.findById(id)!;
  }

  update(
    revisionId: string,
    updates: {
      payload: RevisionPayload;
      status: Extract<RevisionStatus, 'draft' | 'pending_review'>;
      diffs: FieldDiff[];
      diffScore: number;
      isNewCenter: boolean;
      reviewNote?: string | null;
    }
  ): Revision {
    this.db
      .prepare(
        `UPDATE revisions
         SET payload_json = ?, status = ?, review_note = ?, diff_json = ?, diff_score = ?, is_new_center = ?
         WHERE id = ?`
      )
      .run(
        JSON.stringify(updates.payload),
        updates.status,
        updates.reviewNote ?? null,
        JSON.stringify(updates.diffs),
        updates.diffScore,
        updates.isNewCenter ? 1 : 0,
        revisionId
      );

    return this.findById(revisionId)!;
  }

  markApproved(
    revisionId: string,
    input: {
      centerId: string;
      reviewedBy: string;
      reviewedAt: string;
      reviewNote?: string | null;
      diffs: FieldDiff[];
      diffScore: number;
    }
  ): Revision {
    this.db
      .prepare(
        `UPDATE revisions
         SET center_id = ?, status = 'approved', review_note = COALESCE(?, review_note),
             reviewed_by = ?, reviewed_at = ?, diff_json = ?, diff_score = ?
         WHERE id = ?`
      )
      .run(
        input.centerId,
        input.reviewNote ?? null,
        input.reviewedBy,
        input.reviewedAt,
        JSON.stringify(input.diffs),
        input.diffScore,
        revisionId
      );
    return this.findById(revisionId)!;
  }

  markRejected(
    revisionId: string,
    input: {
      reviewedBy: string;
      reviewedAt: string;
      reviewNote?: string | null;
    }
  ): Revision {
    this.db
      .prepare(
        `UPDATE revisions
         SET status = 'rejected', review_note = ?, reviewed_by = ?, reviewed_at = ?
         WHERE id = ?`
      )
      .run(input.reviewNote ?? null, input.reviewedBy, input.reviewedAt, revisionId);
    return this.findById(revisionId)!;
  }
}
