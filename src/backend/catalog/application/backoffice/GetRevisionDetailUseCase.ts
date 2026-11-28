import { NotFoundError } from '@/backend/shared/domain/errors/DomainError';
import type { CenterRepository } from '../../domain/ports/CenterRepository';
import type { RevisionRepository } from '../../domain/ports/RevisionRepository';
import type { Center, CenterInternalData, CenterStatus, Revision } from '../../domain/types';

export interface RevisionDetailResult {
  revision: Revision;
  publishedCenter: Center | null;
  internalData: CenterInternalData | null;
  centerStatus: CenterStatus | null;
}

export class GetRevisionDetailUseCase {
  constructor(
    private readonly revisionRepo: RevisionRepository,
    private readonly centerRepo: CenterRepository
  ) {}

  execute(revisionId: string): RevisionDetailResult {
    const revision = this.revisionRepo.findById(revisionId);
    if (!revision) {
      throw new NotFoundError('Revisión no encontrada');
    }

    const centerRecord = revision.centerId ? this.centerRepo.findById(revision.centerId) : null;

    return {
      revision,
      publishedCenter: centerRecord?.published ?? null,
      internalData: centerRecord?.internal ?? null,
      centerStatus: centerRecord?.status ?? null,
    };
  }
}
