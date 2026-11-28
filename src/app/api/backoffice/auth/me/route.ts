import { NextResponse } from 'next/server';
import { handleApiError, requireBackofficeAuth } from '../../_http';

export async function GET(request: Request) {
  try {
    const { user } = requireBackofficeAuth(request);
    return NextResponse.json({ user }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
