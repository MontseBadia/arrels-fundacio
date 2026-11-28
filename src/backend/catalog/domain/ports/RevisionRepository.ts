import type {
  FieldDiff,
  Revision,
  RevisionPayload,
  RevisionSource,
  RevisionStatus,
} from '../types';

export interface CreateRevisionInput {
  id?: string;
  centerId: string | null;
  status: Extract<RevisionStatus, 'draft' | 'pending_review'>;
  source: RevisionSource;
  payload: RevisionPayload;
  diffs: FieldDiff[];
  diffScore: number;
  isNewCenter: boolean;
  reviewNote?: string | null;
  createdBy: string;
  createdAt?: string;
}

export interface RevisionRepository {
  list(status?: RevisionStatus): Revision[];
  findById(id: string): Revision | null;
  create(input: CreateRevisionInput): Revision;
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
  ): Revision;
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
  ): Revision;
  markRejected(
    revisionId: string,
    input: {
      reviewedBy: string;
      reviewedAt: string;
      reviewNote?: string | null;
    }
  ): Revision;
}
