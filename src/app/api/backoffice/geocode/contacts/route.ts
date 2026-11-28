import { NextResponse } from 'next/server';
import { ValidationError } from '@/backend/shared/domain/errors/DomainError';
import { handleApiError, parseJsonBody, requireBackofficeAuth } from '../../_http';

/**
 * POST /api/backoffice/geocode/contacts
 * Body: { name?, latitude, longitude, website? }
 * Best effort: devuelve { contacts: { phone?, email?, website?, sources } }.
 */
export async function POST(request: Request) {
  try {
    const { container } = requireBackofficeAuth(request);
    const body = await parseJsonBody<Record<string, unknown>>(request);
    const latitude = Number(body.latitude);
    const longitude = Number(body.longitude);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      throw new ValidationError('Coordenadas obligatorias');
    }
    const contacts = await container.findCenterContacts.execute({
      name: typeof body.name === 'string' ? body.name.slice(0, 200) : undefined,
      website: typeof body.website === 'string' ? body.website.slice(0, 500) : undefined,
      latitude,
      longitude,
    });
    return NextResponse.json({ contacts }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
