import { NextResponse } from 'next/server';
import { getBackofficeContainer } from '@/backend/infrastructure/backoffice-container';
import { handleApiError, parseJsonBody, setSessionCookie } from '../../_http';

export async function POST(request: Request) {
  try {
    const body = await parseJsonBody<{ email?: string; password?: string }>(request);
    const container = getBackofficeContainer();
    const { token, user } = container.loginStaff.execute({
      email: body.email,
      password: body.password,
    });

    const response = NextResponse.json({ user }, { status: 200 });
    setSessionCookie(response, token, request);
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
