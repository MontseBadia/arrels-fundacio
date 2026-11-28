import { ValidationError } from '@/backend/shared/domain/errors/DomainError';
import type { CenterRepository } from '../../domain/ports/CenterRepository';
import type { RevisionRepository } from '../../domain/ports/RevisionRepository';
import type { SnapshotRepository } from '../../domain/ports/SnapshotRepository';
import { computeCenterDiff } from '../../domain/services/CenterDiffService';
import type { CenterRecord, Revision, Snapshot } from '../../domain/types';
import {
  generateExternalToken,
  normalizeAndValidateCenter,
  normalizeInternalData,
} from './_helpers';

export type CreateCenterMode = 'draft' | 'pending_review' | 'publish';

export interface CreateCenterInput {
  center: unknown;
  internal?: unknown;
  mode?: CreateCenterMode;
  reviewNote?: string | null;
  actorName: string;
}

export interface CreateCenterResult {
  center: CenterRecord;
  snapshot: Snapshot | null;
  revision: Revision | null;
}

export class CreateCenterUseCase {
  constructor(
    private readonly centerRepo: CenterRepository,
    private readonly revisionRepo: RevisionRepository,
    private readonly snapshotRepo: SnapshotRepository
  ) {}

  execute(input: CreateCenterInput): CreateCenterResult {
    const validatedCenter = normalizeAndValidateCenter(input.center);
    const internal = normalizeInternalData(input.internal);

    const existing = this.centerRepo.findById(validatedCenter.id);
    if (existing) {
      throw new ValidationError(`Ya existe un centro con id "${validatedCenter.id}"`);
    }

    const mode: CreateCenterMode =
      input.mode ?? (validatedCenter.status === 'draft_only' ? 'draft' : 'publish');

    if (mode !== 'draft' && mode !== 'pending_review' && mode !== 'publish') {
      throw new ValidationError('Modo de creación inválido (usa draft, pending_review o publish)');
    }

    const now = new Date().toISOString();
    const token = generateExternalToken();

    if (mode === 'publish') {
      const effectiveStatus = validatedCenter.status === 'draft_only' ? 'active' : validatedCenter.status;
      const publishedCenter = {
        ...validatedCenter,
        status: effectiveStatus,
        lastReviewedAt: now,
      };

      const savedCenter = this.centerRepo.save({
        id: publishedCenter.id,
        status: effectiveStatus,
        district: publishedCenter.district,
        socialServicesBlock: publishedCenter.socialServicesBlock,
        published: publishedCenter,
        internal,
        externalEditToken: token,
        lastReviewedAt: now,
        createdAt: now,
        updatedAt: now,
      });

      const diff = computeCenterDiff(null, publishedCenter);
      const snapshot = this.snapshotRepo.createNextVersion({
        centerId: publishedCenter.id,
        published: publishedCenter,
        source: 'internal',
        diffSummary: diff.diffs,
        publishedBy: input.actorName,
        publishedAt: now,
      });

      return {
        center: savedCenter,
        snapshot,
        revision: null,
      };
    }

    const savedCenter = this.centerRepo.save({
      id: validatedCenter.id,
      status: 'draft_only',
      district: validatedCenter.district,
      socialServicesBlock: validatedCenter.socialServicesBlock,
      published: null,
      internal,
      externalEditToken: token,
      lastReviewedAt: null,
      createdAt: now,
      updatedAt: now,
    });

    const diff = computeCenterDiff(null, validatedCenter);
    const revision = this.revisionRepo.create({
      centerId: savedCenter.id,
      status: mode,
      source: 'internal',
      payload: { center: validatedCenter, internal },
      diffs: diff.diffs,
      diffScore: diff.diffScore,
      isNewCenter: true,
      reviewNote: input.reviewNote ?? null,
      createdBy: input.actorName,
      createdAt: now,
    });

    return {
      center: savedCenter,
      snapshot: null,
      revision,
    };
  }
}
