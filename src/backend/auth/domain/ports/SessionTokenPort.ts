import type { PublicStaffUser, SessionClaims } from '../StaffUser';

export interface SessionTokenPort {
  sign(user: PublicStaffUser, ttlSeconds?: number): string;
  verify(token: string): SessionClaims | null;
}
