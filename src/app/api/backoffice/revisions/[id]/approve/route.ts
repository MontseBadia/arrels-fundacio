import { NextResponse } from 'next/server';
import { handleApiError, parseJsonBody, requireBackofficeAuth } from '../../../_http';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { container, user } = requireBackofficeAuth(request);
    const { id } = await context.params;
    const body = await parseJsonBody<{ reviewNote?: string | null }>(request, true);

    const result = container.approveRevision.execute({
      revisionId: id,
      reviewedBy: user.name,
      reviewNote: body.reviewNote,
    });

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
