import { NotFoundError } from '@/backend/shared/domain/errors/DomainError';
import type { CenterRepository } from '../../domain/ports/CenterRepository';
import { generateExternalToken } from './_helpers';

export interface RotateExternalTokenResult {
  centerId: string;
  externalEditToken: string;
}

export class RotateExternalTokenUseCase {
  constructor(private readonly centerRepo: CenterRepository) {}

  execute(centerId: string): RotateExternalTokenResult {
    const existing = this.centerRepo.findById(centerId);
    if (!existing) {
      throw new NotFoundError('Centro no encontrado');
    }

    const newToken = generateExternalToken();
    this.centerRepo.updateExternalToken(centerId, newToken);

    return {
      centerId,
      externalEditToken: newToken,
    };
  }
}
