import { NotFoundError } from '@/backend/shared/domain/errors/DomainError';
import type { CenterRepository } from '../../domain/ports/CenterRepository';
import type { SnapshotRepository } from '../../domain/ports/SnapshotRepository';
import type { Snapshot } from '../../domain/types';

export interface CenterHistoryResult {
  centerId: string;
  snapshots: Snapshot[];
}

export class GetCenterHistoryUseCase {
  constructor(
    private readonly centerRepo: CenterRepository,
    private readonly snapshotRepo: SnapshotRepository
  ) {}

  execute(centerId: string): CenterHistoryResult {
    const existing = this.centerRepo.findById(centerId);
    if (!existing) {
      throw new NotFoundError('Centro no encontrado');
    }

    const snapshots = this.snapshotRepo.listByCenterId(centerId);
    return {
      centerId,
      snapshots,
    };
  }
}
