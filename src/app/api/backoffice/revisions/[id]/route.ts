import { NextResponse } from 'next/server';
import type { RevisionStatus } from '@/backend/catalog/domain/types';
import { handleApiError, parseJsonBody, requireBackofficeAuth } from '../../_http';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { container } = requireBackofficeAuth(request);
    const { id } = await context.params;
    const result = container.getRevisionDetail.execute(id);
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { container } = requireBackofficeAuth(request);
    const { id } = await context.params;
    const body = await parseJsonBody<{
      center?: unknown;
      internal?: unknown;
      status?: Extract<RevisionStatus, 'draft' | 'pending_review'>;
      reviewNote?: string | null;
    }>(request);

    const result = container.editPendingRevision.execute({
      revisionId: id,
      center: body.center,
      internal: body.internal,
      status: body.status,
      reviewNote: body.reviewNote,
    });

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
