import { createHash } from 'node:crypto';
import { NextResponse } from 'next/server';
import { getFrontofficeContainer } from '@/backend/infrastructure/frontoffice-container';
import { DomainError } from '@/backend/shared/domain/errors/DomainError';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const CACHE_CONTROL_HEADER = 'public, max-age=60, stale-while-revalidate=300';

function computeCatalogEtag(payload: {
  version: string;
  centers: unknown[];
  socialServices: unknown[];
}): string {
  const hash = createHash('sha256')
    .update(JSON.stringify(payload))
    .digest('hex')
    .slice(0, 20);
  return `"${hash}"`;
}

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const container = getFrontofficeContainer();
    const catalog = container.getPublicCatalogUseCase.execute();
    const etag = computeCatalogEtag({
      version: catalog.version,
      centers: catalog.centers,
      socialServices: catalog.socialServices,
    });

    const ifNoneMatch = request.headers.get('if-none-match');
    if (ifNoneMatch && ifNoneMatch.split(',').map((s) => s.trim()).includes(etag)) {
      return new NextResponse(null, {
        status: 304,
        headers: {
          'Cache-Control': CACHE_CONTROL_HEADER,
          ETag: etag,
        },
      });
    }

    return NextResponse.json(catalog, {
      status: 200,
      headers: {
        'Cache-Control': CACHE_CONTROL_HEADER,
        ETag: etag,
      },
    });
  } catch (error) {
    if (error instanceof DomainError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.statusCode }
      );
    }
    return NextResponse.json(
      { error: 'Error al obtener el catálogo público' },
      { status: 500 }
    );
  }
}
