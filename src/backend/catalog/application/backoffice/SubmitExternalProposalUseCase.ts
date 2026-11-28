import { NotFoundError } from '@/backend/shared/domain/errors/DomainError';
import type { CenterRepository } from '../../domain/ports/CenterRepository';
import type { RevisionRepository } from '../../domain/ports/RevisionRepository';
import { computeCenterDiff } from '../../domain/services/CenterDiffService';
import type { CenterInternalData, Revision } from '../../domain/types';
import { normalizeAndValidateCenter, normalizeInternalData } from './_helpers';

export interface SubmitExternalProposalInput {
  center: unknown;
  internal?: unknown;
  reviewNote?: string | null;
  submittedBy?: string;
}

export class SubmitExternalProposalUseCase {
  constructor(
    private readonly centerRepo: CenterRepository,
    private readonly revisionRepo: RevisionRepository
  ) {}

  executeForToken(token: string, input: SubmitExternalProposalInput): { revision: Revision } {
    const cleanToken = token.trim();
    const record = cleanToken ? this.centerRepo.findByExternalToken(cleanToken) : null;
    if (!record) {
      throw new NotFoundError('Enlace de actualización no válido o revocado');
    }

    const validatedCenter = normalizeAndValidateCenter(input.center, { forcedId: record.id });
    const diff = computeCenterDiff(record.published, validatedCenter);

    const revision = this.revisionRepo.create({
      centerId: record.id,
      status: 'pending_review',
      source: 'external_form',
      payload: {
        center: validatedCenter,
      },
      diffs: diff.diffs,
      diffScore: diff.diffScore,
      isNewCenter: diff.isNewCenter,
      reviewNote: input.reviewNote ?? null,
      createdBy: input.submittedBy?.trim() || validatedCenter.name,
    });

    return { revision };
  }

  executeNew(input: SubmitExternalProposalInput): { revision: Revision } {
    const validatedCenter = normalizeAndValidateCenter(input.center);
    const diff = computeCenterDiff(null, validatedCenter);

    // En altas nuevas externas solo se aceptan datos de contacto de la entidad para verificación
    let safeContact: CenterInternalData | undefined;
    if (input.internal !== undefined) {
      const parsed = normalizeInternalData(input.internal);
      if (parsed.contactName || parsed.contactEmail || parsed.contactPhone) {
        safeContact = {
          contactName: parsed.contactName,
          contactEmail: parsed.contactEmail,
          contactPhone: parsed.contactPhone,
        };
      }
    }

    const revision = this.revisionRepo.create({
      centerId: null,
      status: 'pending_review',
      source: 'external_form',
      payload: {
        center: validatedCenter,
        internal: safeContact,
      },
      diffs: diff.diffs,
      diffScore: diff.diffScore,
      isNewCenter: true,
      reviewNote: input.reviewNote ?? null,
      createdBy: input.submittedBy?.trim() || validatedCenter.name,
    });

    return { revision };
  }
}
