import { UnauthorizedError, ValidationError } from '@/backend/shared/domain/errors/DomainError';
import type { PublicStaffUser } from '../domain/StaffUser';
import type { PasswordHasherPort } from '../domain/ports/PasswordHasherPort';
import type { SessionTokenPort } from '../domain/ports/SessionTokenPort';
import type { StaffUserRepository } from '../domain/ports/StaffUserRepository';

export interface LoginStaffInput {
  email?: string;
  password?: string;
}

export interface LoginStaffResult {
  token: string;
  user: PublicStaffUser;
}

export class LoginStaffUseCase {
  constructor(
    private readonly staffUserRepo: StaffUserRepository,
    private readonly passwordHasher: PasswordHasherPort,
    private readonly sessionTokenService: SessionTokenPort
  ) {}

  execute(input: LoginStaffInput): LoginStaffResult {
    const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
    const password = typeof input.password === 'string' ? input.password : '';

    if (!email || !password) {
      throw new ValidationError('Email y contraseña obligatorios');
    }

    const user = this.staffUserRepo.findByEmail(email);
    if (!user || !this.passwordHasher.verify(password, user.passwordHash)) {
      throw new UnauthorizedError('Credenciales inválidas');
    }

    const publicUser: PublicStaffUser = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    };

    const token = this.sessionTokenService.sign(publicUser);
    return { token, user: publicUser };
  }
}
