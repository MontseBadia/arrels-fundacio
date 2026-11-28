import { NextResponse } from 'next/server';
import type { CenterStatus, ServiceStatus } from '@/backend/catalog/domain/types';
import { handleApiError, parseJsonBody, requireBackofficeAuth } from '../../../_http';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { container, user } = requireBackofficeAuth(request);
    const { id } = await context.params;
    const body = await parseJsonBody<{
      status?: CenterStatus;
      serviceId?: string;
      serviceStatus?: ServiceStatus;
    }>(request);

    const result = container.toggleCenterOrServiceStatus.execute({
      centerId: id,
      status: body.status,
      serviceId: body.serviceId,
      serviceStatus: body.serviceStatus,
      actorName: user.name,
    });

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
