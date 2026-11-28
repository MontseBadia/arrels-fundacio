import { NextResponse } from 'next/server';
import type { PublicStaffUser } from '@/backend/auth/domain/StaffUser';
import {
  getBackofficeContainer,
  type BackofficeContainer,
} from '@/backend/infrastructure/backoffice-container';
import { DomainError, ValidationError } from '@/backend/shared/domain/errors/DomainError';

export const SESSION_COOKIE_NAME = 'arrels_session';
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

export function extractSessionToken(request: Request): string | null {
  const maybeNextReq = request as Request & {
    cookies?: { get: (name: string) => { value: string } | undefined };
  };
  const cookieFromNext = maybeNextReq.cookies?.get(SESSION_COOKIE_NAME)?.value;
  if (cookieFromNext) return cookieFromNext;

  const cookieHeader = request.headers.get('cookie');
  if (!cookieHeader) return null;

  for (const part of cookieHeader.split(';')) {
    const eqIndex = part.indexOf('=');
    if (eqIndex === -1) continue;
    const key = part.slice(0, eqIndex).trim();
    if (key === SESSION_COOKIE_NAME) {
      const rawValue = part.slice(eqIndex + 1).trim();
      try {
        return decodeURIComponent(rawValue);
      } catch {
        return rawValue;
      }
    }
  }
  return null;
}

export function requireBackofficeAuth(request: Request): {
  container: BackofficeContainer;
  user: PublicStaffUser;
} {
  const container = getBackofficeContainer();
  const token = extractSessionToken(request);
  const user = container.verifySession.execute(token);
  return { container, user };
}

function shouldUseSecureCookie(request?: Request): boolean {
  if (process.env.COOKIE_SECURE === 'true') return true;
  if (process.env.COOKIE_SECURE === 'false') return false;
  if (!request) return false;
  const proto = request.headers.get('x-forwarded-proto');
  if (proto) return proto.split(',')[0].trim() === 'https';
  return request.url.startsWith('https://');
}

export function setSessionCookie(response: NextResponse, token: string, request?: Request): void {
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: shouldUseSecureCookie(request),
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export function clearSessionCookie(response: NextResponse, request?: Request): void {
  response.cookies.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: shouldUseSecureCookie(request),
    maxAge: 0,
  });
}

export async function parseJsonBody<T = Record<string, unknown>>(
  request: Request,
  optional = false
): Promise<T> {
  const text = await request.text();
  if (!text.trim()) {
    if (optional) return {} as T;
    throw new ValidationError('El cuerpo JSON es obligatorio');
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new ValidationError('Formato JSON inválido');
  }
}

export function handleApiError(error: unknown): NextResponse {
  if (error instanceof DomainError) {
    return NextResponse.json(
      { error: error.message, code: error.code },
      { status: error.statusCode }
    );
  }
  console.error('[API Error]', error);
  return NextResponse.json(
    { error: 'Error interno del servidor', code: 'INTERNAL_ERROR' },
    { status: 500 }
  );
}
