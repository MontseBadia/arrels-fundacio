import { NextResponse } from 'next/server';
import type { RevisionStatus } from '@/backend/catalog/domain/types';
import { handleApiError, parseJsonBody, requireBackofficeAuth } from '../_http';

export async function GET(request: Request) {
  try {
    const { container } = requireBackofficeAuth(request);
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status') ?? undefined;
    const result = container.listPendingRevisions.execute(status);
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { container, user } = requireBackofficeAuth(request);
    const body = await parseJsonBody<{
      centerId?: string | null;
      status?: Extract<RevisionStatus, 'draft' | 'pending_review'>;
      center?: unknown;
      internal?: unknown;
      reviewNote?: string | null;
    }>(request);

    const result = container.saveRevision.execute({
      centerId: body.centerId,
      status: body.status,
      center: body.center,
      internal: body.internal,
      reviewNote: body.reviewNote,
      createdBy: user.name,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
