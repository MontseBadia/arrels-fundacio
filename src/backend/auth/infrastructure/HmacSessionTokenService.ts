import crypto from 'node:crypto';
import type { PublicStaffUser, SessionClaims } from '../domain/StaffUser';
import type { SessionTokenPort } from '../domain/ports/SessionTokenPort';

const DEFAULT_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 días

export class HmacSessionTokenService implements SessionTokenPort {
  private readonly secret: string;

  constructor(secret?: string) {
    this.secret = secret ?? (process.env.AUTH_SECRET || 'arrels-dev-secret-change-in-production');
  }

  sign(user: PublicStaffUser, ttlSeconds = DEFAULT_TTL_SECONDS): string {
    const now = Math.floor(Date.now() / 1000);
    const claims: SessionClaims = {
      userId: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      iat: now,
      exp: now + ttlSeconds,
    };

    const payloadB64 = Buffer.from(JSON.stringify(claims), 'utf8').toString('base64url');
    const signature = this.computeSignature(payloadB64);
    return `${payloadB64}.${signature}`;
  }

  verify(token: string): SessionClaims | null {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [payloadB64, providedSig] = parts;
    if (!payloadB64 || !providedSig) return null;

    const expectedSig = this.computeSignature(payloadB64);
    const providedBuf = Buffer.from(providedSig, 'utf8');
    const expectedBuf = Buffer.from(expectedSig, 'utf8');

    if (providedBuf.length !== expectedBuf.length) return null;
    if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) return null;

    try {
      const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as SessionClaims;
      if (!parsed || typeof parsed.userId !== 'string' || typeof parsed.exp !== 'number') {
        return null;
      }
      const now = Math.floor(Date.now() / 1000);
      if (now >= parsed.exp) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  private computeSignature(payloadB64: string): string {
    return crypto.createHmac('sha256', this.secret).update(payloadB64).digest('base64url');
  }
}
