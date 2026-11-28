import { NextResponse } from 'next/server';
import { getBackofficeContainer } from '@/backend/infrastructure/backoffice-container';
import { handleApiError, parseJsonBody } from '@/app/api/backoffice/_http';

export async function GET(
  _request: Request,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    const container = getBackofficeContainer();
    const result = container.getExternalForm.execute(token);
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    const body = await parseJsonBody<Record<string, unknown>>(request);
    const container = getBackofficeContainer();

    const centerInput =
      body.center && typeof body.center === 'object' ? body.center : body;

    const result = container.submitExternalProposal.executeForToken(token, {
      center: centerInput,
      reviewNote: typeof body.reviewNote === 'string' ? body.reviewNote : null,
      submittedBy: typeof body.submittedBy === 'string' ? body.submittedBy : undefined,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
