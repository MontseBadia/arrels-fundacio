export type StaffRole = 'admin' | 'editor';

export interface StaffUser {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  role: StaffRole | string;
  createdAt: string;
}

export interface PublicStaffUser {
  id: string;
  email: string;
  name: string;
  role: StaffRole | string;
}

export interface SessionClaims {
  userId: string;
  email: string;
  name: string;
  role: StaffRole | string;
  iat: number;
  exp: number;
}
