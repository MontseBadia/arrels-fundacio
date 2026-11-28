import { NotFoundError, ValidationError } from '@/backend/shared/domain/errors/DomainError';
import type { CenterRepository } from '../../domain/ports/CenterRepository';
import type { RevisionRepository } from '../../domain/ports/RevisionRepository';
import { computeCenterDiff } from '../../domain/services/CenterDiffService';
import type { Revision, RevisionStatus } from '../../domain/types';
import { normalizeAndValidateCenter, normalizeInternalData } from './_helpers';

export interface SaveRevisionInput {
  centerId?: string | null;
  status?: Extract<RevisionStatus, 'draft' | 'pending_review'>;
  center: unknown;
  internal?: unknown;
  reviewNote?: string | null;
  createdBy: string;
}

export class SaveRevisionUseCase {
  constructor(
    private readonly centerRepo: CenterRepository,
    private readonly revisionRepo: RevisionRepository
  ) {}

  execute(input: SaveRevisionInput): { revision: Revision } {
    const targetStatus = input.status ?? 'pending_review';
    if (targetStatus !== 'draft' && targetStatus !== 'pending_review') {
      throw new ValidationError('El estado inicial de una revisión debe ser draft o pending_review');
    }

    const centerId = input.centerId?.trim() || null;
    let existingCenter = null;

    if (centerId) {
      existingCenter = this.centerRepo.findById(centerId);
      if (!existingCenter) {
        throw new NotFoundError('Centro no encontrado');
      }
    }

    const validatedCenter = normalizeAndValidateCenter(
      input.center,
      centerId ? { forcedId: centerId } : {}
    );
    const internal =
      input.internal !== undefined
        ? normalizeInternalData(input.internal)
        : (existingCenter?.internal ?? {});

    const diff = computeCenterDiff(existingCenter?.published ?? null, validatedCenter);

    const revision = this.revisionRepo.create({
      centerId,
      status: targetStatus,
      source: 'internal',
      payload: {
        center: validatedCenter,
        internal,
      },
      diffs: diff.diffs,
      diffScore: diff.diffScore,
      isNewCenter: diff.isNewCenter,
      reviewNote: input.reviewNote ?? null,
      createdBy: input.createdBy,
    });

    return { revision };
  }
}
