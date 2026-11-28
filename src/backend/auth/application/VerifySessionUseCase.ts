import { UnauthorizedError } from '@/backend/shared/domain/errors/DomainError';
import type { PublicStaffUser } from '../domain/StaffUser';
import type { SessionTokenPort } from '../domain/ports/SessionTokenPort';
import type { StaffUserRepository } from '../domain/ports/StaffUserRepository';

export class VerifySessionUseCase {
  constructor(
    private readonly sessionTokenService: SessionTokenPort,
    private readonly staffUserRepo: StaffUserRepository
  ) {}

  execute(token: string | null | undefined): PublicStaffUser {
    if (!token || typeof token !== 'string') {
      throw new UnauthorizedError('Sesión requerida');
    }

    const claims = this.sessionTokenService.verify(token);
    if (!claims) {
      throw new UnauthorizedError('Sesión inválida o expirada');
    }

    const user = this.staffUserRepo.findById(claims.userId);
    if (!user) {
      throw new UnauthorizedError('Usuario de sesión no válido');
    }

    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    };
  }
}
