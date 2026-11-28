import { NotFoundError } from '@/backend/shared/domain/errors/DomainError';
import { RevisionEntity } from '../../domain/entities/RevisionEntity';
import type { RevisionRepository } from '../../domain/ports/RevisionRepository';
import type { Revision } from '../../domain/types';

export interface RejectRevisionInput {
  revisionId: string;
  reviewedBy: string;
  reviewNote?: string | null;
}

export class RejectRevisionUseCase {
  constructor(private readonly revisionRepo: RevisionRepository) {}

  execute(input: RejectRevisionInput): { revision: Revision } {
    const revision = this.revisionRepo.findById(input.revisionId);
    if (!revision) {
      throw new NotFoundError('Revisión no encontrada');
    }

    RevisionEntity.fromRecord(revision).assertCanResolve();

    const rejected = this.revisionRepo.markRejected(revision.id, {
      reviewedBy: input.reviewedBy,
      reviewedAt: new Date().toISOString(),
      reviewNote: input.reviewNote ?? null,
    });

    return { revision: rejected };
  }
}
