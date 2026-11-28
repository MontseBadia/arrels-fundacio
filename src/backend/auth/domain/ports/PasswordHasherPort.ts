export interface PasswordHasherPort {
  hash(password: string): string;
  verify(password: string, storedHash: string): boolean;
}
