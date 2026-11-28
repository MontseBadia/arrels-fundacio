import { NextResponse } from 'next/server';
import type { ResolveCenterLocationInput } from '@/backend/catalog/application/backoffice/ResolveCenterLocationUseCase';
import { ValidationError } from '@/backend/shared/domain/errors/DomainError';
import { handleApiError, parseJsonBody, requireBackofficeAuth } from '../_http';

/**
 * POST /api/backoffice/geocode
 * Body: { source: 'google_maps', googleMapsUrl } | { source: 'address', address }
 * Devuelve { location } con los campos sugeridos o { location: null } si no se encontró.
 */
export async function POST(request: Request) {
  try {
    const { container } = requireBackofficeAuth(request);
    const body = await parseJsonBody<Partial<Record<string, string>>>(request);

    let input: ResolveCenterLocationInput;
    if (body.source === 'google_maps' && typeof body.googleMapsUrl === 'string') {
      input = { source: 'google_maps', googleMapsUrl: body.googleMapsUrl };
    } else if (body.source === 'address' && typeof body.address === 'string') {
      input = { source: 'address', address: body.address };
    } else {
      throw new ValidationError('Parámetros de geocodificación inválidos');
    }

    const location = await container.resolveCenterLocation.execute(input);
    return NextResponse.json({ location }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
