import { ValidationError } from '@/backend/shared/domain/errors/DomainError';
import type { RevisionRepository } from '../../domain/ports/RevisionRepository';
import { sortPendingRevisions } from '../../domain/services/CenterDiffService';
import type { Revision, RevisionStatus } from '../../domain/types';

const VALID_REVISION_STATUSES: ReadonlySet<string> = new Set<RevisionStatus>([
  'draft',
  'pending_review',
  'approved',
  'rejected',
]);

export class ListPendingRevisionsUseCase {
  constructor(private readonly revisionRepo: RevisionRepository) {}

  execute(status?: string): { revisions: Revision[] } {
    let parsedStatus: RevisionStatus | undefined;

    if (status !== undefined && status !== '' && status !== 'all') {
      if (!VALID_REVISION_STATUSES.has(status)) {
        throw new ValidationError('Estado de revisión inválido');
      }
      parsedStatus = status as RevisionStatus;
    }

    const revisions = this.revisionRepo.list(parsedStatus);
    if (parsedStatus) {
      revisions.sort(sortPendingRevisions);
    }

    return { revisions };
  }
}
