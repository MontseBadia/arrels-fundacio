import crypto from 'node:crypto';
import type { PasswordHasherPort } from '../domain/ports/PasswordHasherPort';

export class ScryptPasswordHasher implements PasswordHasherPort {
  hash(password: string): string {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(password, salt, 64).toString('hex');
    return `${salt}:${derived}`;
  }

  verify(password: string, storedHash: string): boolean {
    const parts = storedHash.split(':');
    if (parts.length !== 2) return false;
    const [saltHex, hashHex] = parts;
    if (!saltHex || !hashHex) return false;

    try {
      const expected = Buffer.from(hashHex, 'hex');
      const derived = crypto.scryptSync(password, saltHex, 64);
      if (expected.length !== derived.length) return false;
      return crypto.timingSafeEqual(derived, expected);
    } catch {
      return false;
    }
  }
}
