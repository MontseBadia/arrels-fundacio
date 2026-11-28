import { NextResponse } from 'next/server';
import { handleApiError, requireBackofficeAuth } from '../../../_http';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { container } = requireBackofficeAuth(request);
    const { id } = await context.params;
    const result = container.rotateExternalToken.execute(id);
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
