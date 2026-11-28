import { NotFoundError } from '@/backend/shared/domain/errors/DomainError';
import type { CenterRepository } from '../../domain/ports/CenterRepository';
import type { RevisionRepository } from '../../domain/ports/RevisionRepository';
import type { Center } from '../../domain/types';
import { sanitizeCenterPublicFields } from './_helpers';

export class GetExternalFormUseCase {
  constructor(
    private readonly centerRepo: CenterRepository,
    private readonly revisionRepo?: RevisionRepository
  ) {}

  execute(token: string): { center: Center } {
    const cleanToken = token.trim();
    if (!cleanToken) {
      throw new NotFoundError('Enlace no válido');
    }

    const record = this.centerRepo.findByExternalToken(cleanToken);
    if (!record) {
      throw new NotFoundError('Enlace de actualización no válido o revocado');
    }

    let sourceCenter: Center | null = record.published;
    if (!sourceCenter && this.revisionRepo) {
      const latestRev = this.revisionRepo
        .list()
        .find((r) => r.centerId === record.id && r.status !== 'rejected');
      sourceCenter = latestRev?.payload.center ?? null;
    }

    if (!sourceCenter) {
      throw new NotFoundError('No hay datos públicos disponibles para este centro');
    }

    return {
      center: sanitizeCenterPublicFields(sourceCenter),
    };
  }
}
