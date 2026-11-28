import { NextResponse } from 'next/server';
import type { CreateCenterMode } from '@/backend/catalog/application/backoffice/CreateCenterUseCase';
import type {
  AccessType,
  BarcelonaDistrictId,
  CenterStatus,
  ServiceCategory,
} from '@/backend/catalog/domain/types';
import { handleApiError, parseJsonBody, requireBackofficeAuth } from '../_http';

export async function GET(request: Request) {
  try {
    const { container } = requireBackofficeAuth(request);
    const { searchParams } = new URL(request.url);

    const hasPendingParam = searchParams.get('hasPendingRevision');
    const hasPendingRevision =
      hasPendingParam === 'true' ? true : hasPendingParam === 'false' ? false : undefined;

    const result = container.listCenters.execute({
      search: searchParams.get('search') ?? undefined,
      status: (searchParams.get('status') as CenterStatus | 'all' | null) ?? undefined,
      district: (searchParams.get('district') as BarcelonaDistrictId | 'all' | null) ?? undefined,
      category: (searchParams.get('category') as ServiceCategory | 'all' | null) ?? undefined,
      accessType: (searchParams.get('accessType') as AccessType | 'all' | null) ?? undefined,
      hasPendingRevision,
    });

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { container, user } = requireBackofficeAuth(request);
    const body = await parseJsonBody<Record<string, unknown>>(request);

    const centerInput =
      body.center && typeof body.center === 'object' ? body.center : body;
    const mode = body.mode as CreateCenterMode | undefined;

    const result = container.createCenter.execute({
      center: centerInput,
      internal: body.internal,
      mode,
      reviewNote: typeof body.reviewNote === 'string' ? body.reviewNote : null,
      actorName: user.name,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
