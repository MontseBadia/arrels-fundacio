import { NotFoundError } from '@/backend/shared/domain/errors/DomainError';
import type { CenterRepository } from '../../domain/ports/CenterRepository';
import type { RevisionRepository } from '../../domain/ports/RevisionRepository';
import type { SnapshotRepository } from '../../domain/ports/SnapshotRepository';
import type { CenterRecord, Revision, Snapshot } from '../../domain/types';

export interface CenterDetailResult {
  center: CenterRecord;
  revisions: Revision[];
  snapshots: Snapshot[];
}

export class GetCenterDetailUseCase {
  constructor(
    private readonly centerRepo: CenterRepository,
    private readonly revisionRepo: RevisionRepository,
    private readonly snapshotRepo: SnapshotRepository
  ) {}

  execute(centerId: string): CenterDetailResult {
    const center = this.centerRepo.findById(centerId);
    if (!center) {
      throw new NotFoundError('Centro no encontrado');
    }

    const revisions = this.revisionRepo
      .list()
      .filter((rev) => rev.centerId === centerId);
    const snapshots = this.snapshotRepo.listByCenterId(centerId);

    return {
      center,
      revisions,
      snapshots,
    };
  }
}
