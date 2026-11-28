import type Database from 'better-sqlite3';
import { toPublicCenter } from '@/backend/catalog/domain/entities/CenterAggregate';
import type {
  CenterRepository,
  UpsertCenterInput,
} from '@/backend/catalog/domain/ports/CenterRepository';
import type {
  Center,
  CenterInternalData,
  CenterRecord,
  CenterStatus,
  PublicCatalog,
  PublicCenter,
} from '@/backend/catalog/domain/types';
import { BARCELONA_DISTRICTS } from '@/backend/shared/domain/value-objects/District';

interface CenterRow {
  id: string;
  status: CenterStatus;
  district: Center['district'];
  social_services_block: Center['socialServicesBlock'];
  published_json: string | null;
  internal_json: string;
  external_edit_token: string | null;
  last_reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

function mapCenterRow(row: CenterRow): CenterRecord {
  return {
    id: row.id,
    status: row.status,
    district: row.district,
    socialServicesBlock: row.social_services_block,
    published: row.published_json ? (JSON.parse(row.published_json) as Center) : null,
    internal: JSON.parse(row.internal_json || '{}') as CenterInternalData,
    externalEditToken: row.external_edit_token,
    lastReviewedAt: row.last_reviewed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class SqliteCenterRepository implements CenterRepository {
  constructor(private readonly db: Database.Database) {}

  getPublicCatalog(): PublicCatalog {
    const rows = this.db
      .prepare(
        `SELECT * FROM centers
         WHERE status = 'active' AND published_json IS NOT NULL
         ORDER BY updated_at DESC`
      )
      .all() as CenterRow[];

    const publicCenters: PublicCenter[] = [];
    for (const row of rows) {
      const center = JSON.parse(row.published_json!) as Center;
      center.status = row.status;
      center.lastReviewedAt = row.last_reviewed_at;
      const projected = toPublicCenter(center);
      if (projected) publicCenters.push(projected);
    }

    publicCenters.sort((a, b) => a.name.localeCompare(b.name, 'es'));
    const socialServices = publicCenters.filter((c) => c.socialServicesBlock !== 'none');
    const latestUpdate = rows.reduce((max, r) => (r.updated_at > max ? r.updated_at : max), '');

    return {
      version: latestUpdate || new Date().toISOString(),
      generatedAt: new Date().toISOString(),
      districts: BARCELONA_DISTRICTS.map((d) => ({ id: d.id, name: d.name })),
      centers: publicCenters,
      socialServices,
    };
  }

  listAll(): CenterRecord[] {
    const rows = this.db
      .prepare(`SELECT * FROM centers ORDER BY updated_at DESC, id ASC`)
      .all() as CenterRow[];
    return rows.map(mapCenterRow);
  }

  findById(id: string): CenterRecord | null {
    const row = this.db.prepare(`SELECT * FROM centers WHERE id = ?`).get(id) as CenterRow | undefined;
    return row ? mapCenterRow(row) : null;
  }

  findByExternalToken(token: string): CenterRecord | null {
    const row = this.db
      .prepare(`SELECT * FROM centers WHERE external_edit_token = ?`)
      .get(token) as CenterRow | undefined;
    return row ? mapCenterRow(row) : null;
  }

  save(input: UpsertCenterInput): CenterRecord {
    const now = new Date().toISOString();
    const existing = this.findById(input.id);
    const createdAt = existing?.createdAt ?? input.createdAt ?? now;
    const updatedAt = input.updatedAt ?? now;

    this.db
      .prepare(
        `INSERT INTO centers
         (id, status, district, social_services_block, published_json, internal_json, external_edit_token, last_reviewed_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           status = excluded.status,
           district = excluded.district,
           social_services_block = excluded.social_services_block,
           published_json = excluded.published_json,
           internal_json = excluded.internal_json,
           external_edit_token = excluded.external_edit_token,
           last_reviewed_at = excluded.last_reviewed_at,
           updated_at = excluded.updated_at`
      )
      .run(
        input.id,
        input.status,
        input.district,
        input.socialServicesBlock,
        input.published ? JSON.stringify(input.published) : null,
        JSON.stringify(input.internal ?? {}),
        input.externalEditToken,
        input.lastReviewedAt,
        createdAt,
        updatedAt
      );

    return this.findById(input.id)!;
  }

  updateExternalToken(centerId: string, token: string): void {
    this.db
      .prepare(`UPDATE centers SET external_edit_token = ?, updated_at = ? WHERE id = ?`)
      .run(token, new Date().toISOString(), centerId);
  }
}
