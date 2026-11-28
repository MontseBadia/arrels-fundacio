import type { StaffUser } from '../StaffUser';

export interface StaffUserRepository {
  findByEmail(email: string): StaffUser | null;
  findById(id: string): StaffUser | null;
}
