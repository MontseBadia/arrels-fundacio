import {
  InvariantViolationError,
  NotFoundError,
  ValidationError,
} from '@/backend/shared/domain/errors/DomainError';
import { CenterAggregate } from '../../domain/entities/CenterAggregate';
import type { CenterRepository } from '../../domain/ports/CenterRepository';
import type { SnapshotRepository } from '../../domain/ports/SnapshotRepository';
import { centerStatusSchema, serviceStatusSchema } from '../../domain/schemas';
import { computeCenterDiff } from '../../domain/services/CenterDiffService';
import type { CenterRecord, CenterStatus, ServiceStatus, Snapshot } from '../../domain/types';

export interface ToggleStatusInput {
  centerId: string;
  status?: CenterStatus;
  serviceId?: string;
  serviceStatus?: ServiceStatus;
  actorName: string;
}

export interface ToggleStatusResult {
  center: CenterRecord;
  snapshot: Snapshot | null;
}

export class ToggleCenterOrServiceStatusUseCase {
  constructor(
    private readonly centerRepo: CenterRepository,
    private readonly snapshotRepo: SnapshotRepository
  ) {}

  execute(input: ToggleStatusInput): ToggleStatusResult {
    const record = this.centerRepo.findById(input.centerId);
    if (!record) {
      throw new NotFoundError('Centro no encontrado');
    }

    if (input.status === undefined && !(input.serviceId && input.serviceStatus)) {
      throw new ValidationError('Debe especificar status del centro o serviceId y serviceStatus');
    }

    if (input.status !== undefined) {
      const parsed = centerStatusSchema.safeParse(input.status);
      if (!parsed.success) {
        throw new ValidationError('Estado de centro inválido');
      }
    }

    if (input.serviceId !== undefined || input.serviceStatus !== undefined) {
      if (!input.serviceId || !input.serviceStatus) {
        throw new ValidationError('Para cambiar el estado de un servicio se requieren serviceId y serviceStatus');
      }
      const parsedSvc = serviceStatusSchema.safeParse(input.serviceStatus);
      if (!parsedSvc.success) {
        throw new ValidationError('Estado de servicio inválido');
      }
    }

    const now = new Date().toISOString();

    if (!record.published) {
      if (input.serviceId) {
        throw new InvariantViolationError('El centro no tiene ficha publicada para modificar servicios');
      }
      if (input.status === 'active') {
        throw new InvariantViolationError('No se puede activar un centro sin ficha publicada');
      }
      const updatedRecord = this.centerRepo.save({
        id: record.id,
        status: input.status ?? record.status,
        district: record.district,
        socialServicesBlock: record.socialServicesBlock,
        published: null,
        internal: record.internal,
        externalEditToken: record.externalEditToken,
        lastReviewedAt: record.lastReviewedAt,
        createdAt: record.createdAt,
        updatedAt: now,
      });
      return { center: updatedRecord, snapshot: null };
    }

    if (input.serviceId) {
      const serviceExists = record.published.services.some((s) => s.id === input.serviceId);
      if (!serviceExists) {
        throw new NotFoundError('Servicio no encontrado en el centro');
      }
    }

    const updatedAggregate = CenterAggregate.fromCenter(record.published).withToggledStatus(
      input.status,
      input.serviceId,
      input.serviceStatus
    );
    const updatedPublished = updatedAggregate.value;
    const diff = computeCenterDiff(record.published, updatedPublished);

    const savedRecord = this.centerRepo.save({
      id: record.id,
      status: updatedPublished.status,
      district: updatedPublished.district,
      socialServicesBlock: updatedPublished.socialServicesBlock,
      published: updatedPublished,
      internal: record.internal,
      externalEditToken: record.externalEditToken,
      lastReviewedAt: record.lastReviewedAt,
      createdAt: record.createdAt,
      updatedAt: now,
    });

    const snapshot = this.snapshotRepo.createNextVersion({
      centerId: record.id,
      published: updatedPublished,
      source: 'internal',
      diffSummary: diff.diffs,
      publishedBy: input.actorName,
      publishedAt: now,
    });

    return {
      center: savedRecord,
      snapshot,
    };
  }
}
