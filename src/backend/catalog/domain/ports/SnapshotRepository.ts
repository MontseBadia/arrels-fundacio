import type { Center, FieldDiff, RevisionSource, Snapshot } from '../types';

export interface CreateSnapshotInput {
  id?: string;
  centerId: string;
  published: Center;
  source: RevisionSource;
  diffSummary: FieldDiff[];
  publishedBy: string;
  publishedAt: string;
}

export interface SnapshotRepository {
  listByCenterId(centerId: string): Snapshot[];
  createNextVersion(input: CreateSnapshotInput): Snapshot;
}
