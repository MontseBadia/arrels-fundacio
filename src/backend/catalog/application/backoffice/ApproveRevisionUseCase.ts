import { NotFoundError } from '@/backend/shared/domain/errors/DomainError';
import { RevisionEntity } from '../../domain/entities/RevisionEntity';
import type { CenterRepository } from '../../domain/ports/CenterRepository';
import type { RevisionRepository } from '../../domain/ports/RevisionRepository';
import type { SnapshotRepository } from '../../domain/ports/SnapshotRepository';
import { computeCenterDiff } from '../../domain/services/CenterDiffService';
import type { Center, CenterRecord, Revision, Snapshot } from '../../domain/types';
import { generateCenterId, generateExternalToken } from './_helpers';

export interface ApproveRevisionInput {
  revisionId: string;
  reviewedBy: string;
  reviewNote?: string | null;
}

export interface ApproveRevisionResult {
  revision: Revision;
  center: CenterRecord;
  snapshot: Snapshot;
}

export class ApproveRevisionUseCase {
  constructor(
    private readonly revisionRepo: RevisionRepository,
    private readonly centerRepo: CenterRepository,
    private readonly snapshotRepo: SnapshotRepository
  ) {}

  execute(input: ApproveRevisionInput): ApproveRevisionResult {
    const revision = this.revisionRepo.findById(input.revisionId);
    if (!revision) {
      throw new NotFoundError('Revisión no encontrada');
    }

    RevisionEntity.fromRecord(revision).assertCanResolve();

    let targetCenterId = revision.centerId;
    let existingCenter = targetCenterId ? this.centerRepo.findById(targetCenterId) : null;

    if (!targetCenterId) {
      const candidateId = revision.payload.center.id;
      const collision = candidateId ? this.centerRepo.findById(candidateId) : null;
      targetCenterId =
        candidateId && !collision
          ? candidateId
          : generateCenterId(revision.payload.center.name);
      existingCenter = null;
    }

    const now = new Date().toISOString();
    const proposedCenter = revision.payload.center;
    const effectiveStatus =
      proposedCenter.status === 'draft_only' ? 'active' : proposedCenter.status;

    const publishedCenter: Center = {
      ...proposedCenter,
      id: targetCenterId,
      status: effectiveStatus,
      lastReviewedAt: now,
    };

    const mergedInternal = {
      ...(existingCenter?.internal ?? {}),
      ...(revision.payload.internal ?? {}),
    };

    const diff = computeCenterDiff(existingCenter?.published ?? null, publishedCenter);
    const externalEditToken = existingCenter?.externalEditToken ?? generateExternalToken();

    const savedCenter = this.centerRepo.save({
      id: targetCenterId,
      status: effectiveStatus,
      district: publishedCenter.district,
      socialServicesBlock: publishedCenter.socialServicesBlock,
      published: publishedCenter,
      internal: mergedInternal,
      externalEditToken,
      lastReviewedAt: now,
      createdAt: existingCenter?.createdAt ?? now,
      updatedAt: now,
    });

    const approvedRevision = this.revisionRepo.markApproved(revision.id, {
      centerId: targetCenterId,
      reviewedBy: input.reviewedBy,
      reviewedAt: now,
      reviewNote: input.reviewNote ?? null,
      diffs: diff.diffs,
      diffScore: diff.diffScore,
    });

    const snapshot = this.snapshotRepo.createNextVersion({
      centerId: targetCenterId,
      published: publishedCenter,
      source: revision.source,
      diffSummary: diff.diffs,
      publishedBy: input.reviewedBy,
      publishedAt: now,
    });

    return {
      revision: approvedRevision,
      center: savedCenter,
      snapshot,
    };
  }
}
