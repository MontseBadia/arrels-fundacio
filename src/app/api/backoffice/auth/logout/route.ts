import { NextResponse } from 'next/server';
import { clearSessionCookie } from '../../_http';

export async function POST(request: Request) {
  const response = NextResponse.json({ ok: true }, { status: 200 });
  clearSessionCookie(response, request);
  return response;
}
