import { NotFoundError, ValidationError } from '@/backend/shared/domain/errors/DomainError';
import { RevisionEntity } from '../../domain/entities/RevisionEntity';
import type { CenterRepository } from '../../domain/ports/CenterRepository';
import type { RevisionRepository } from '../../domain/ports/RevisionRepository';
import { computeCenterDiff } from '../../domain/services/CenterDiffService';
import type { Revision, RevisionStatus } from '../../domain/types';
import { normalizeAndValidateCenter, normalizeInternalData } from './_helpers';

export interface EditPendingRevisionInput {
  revisionId: string;
  center?: unknown;
  internal?: unknown;
  status?: Extract<RevisionStatus, 'draft' | 'pending_review'>;
  reviewNote?: string | null;
}

export class EditPendingRevisionUseCase {
  constructor(
    private readonly revisionRepo: RevisionRepository,
    private readonly centerRepo: CenterRepository
  ) {}

  execute(input: EditPendingRevisionInput): { revision: Revision } {
    const existing = this.revisionRepo.findById(input.revisionId);
    if (!existing) {
      throw new NotFoundError('Revisión no encontrada');
    }

    RevisionEntity.fromRecord(existing).assertEditable();

    if (input.status !== undefined && input.status !== 'draft' && input.status !== 'pending_review') {
      throw new ValidationError('Solo se puede editar hacia estado draft o pending_review');
    }

    const nextCenter =
      input.center !== undefined
        ? normalizeAndValidateCenter(
            input.center,
            existing.centerId ? { forcedId: existing.centerId } : { forcedId: existing.payload.center.id }
          )
        : existing.payload.center;

    const nextInternal =
      input.internal !== undefined
        ? normalizeInternalData(input.internal)
        : existing.payload.internal;

    const publishedCenter = existing.centerId
      ? (this.centerRepo.findById(existing.centerId)?.published ?? null)
      : null;

    const diff = computeCenterDiff(publishedCenter, nextCenter);
    const nextStatus =
      input.status ?? (existing.status as Extract<RevisionStatus, 'draft' | 'pending_review'>);

    const updated = this.revisionRepo.update(existing.id, {
      payload: {
        center: nextCenter,
        internal: nextInternal,
      },
      status: nextStatus,
      diffs: diff.diffs,
      diffScore: diff.diffScore,
      isNewCenter: diff.isNewCenter,
      reviewNote: input.reviewNote !== undefined ? input.reviewNote : existing.reviewNote,
    });

    return { revision: updated };
  }
}
