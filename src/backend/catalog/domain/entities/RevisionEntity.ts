import { InvariantViolationError } from '@/backend/shared/domain/errors/DomainError';
import type { Revision } from '../types';

export class RevisionEntity {
  private constructor(private readonly revision: Revision) {}

  static fromRecord(revision: Revision): RevisionEntity {
    return new RevisionEntity(revision);
  }

  get value(): Revision {
    return this.revision;
  }

  assertEditable(): void {
    if (this.revision.status === 'approved' || this.revision.status === 'rejected') {
      throw new InvariantViolationError('No se puede modificar una revisión ya resuelta');
    }
  }

  assertCanResolve(): void {
    if (this.revision.status !== 'pending_review' && this.revision.status !== 'draft') {
      throw new InvariantViolationError('La revisión ya fue aprobada o rechazada previamente');
    }
  }
}
