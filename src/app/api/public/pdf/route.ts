import { NextResponse } from 'next/server';
import type {
  GenerateGuidePdfInput,
  PdfGuideMode,
} from '@/backend/catalog/application/frontoffice/GenerateGuidePdfUseCase';
import { getFrontofficeContainer } from '@/backend/infrastructure/frontoffice-container';
import { DomainError, ValidationError } from '@/backend/shared/domain/errors/DomainError';
import type { BarcelonaDistrictId } from '@/backend/shared/domain/value-objects/District';
import type { Lang, ServiceCategory } from '@/backend/shared/domain/value-objects/Policies';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function parseListFromSearchParams(params: URLSearchParams, key: string): string[] {
  const values = params.getAll(key);
  if (values.length === 0) return [];
  return values
    .flatMap((v) => v.split(','))
    .map((v) => v.trim())
    .filter(Boolean);
}

function parseListFromBody(value: unknown, fieldName: string): string[] {
  if (value === undefined || value === null || value === '') return [];
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim()).filter(Boolean);
  }
  if (typeof value === 'string') {
    return value
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
  }
  throw new ValidationError(`Parámetro '${fieldName}' debe ser una lista o texto separado por comas`);
}

function parseBooleanFlag(value: unknown): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value === 1;
  if (typeof value === 'string') {
    const norm = value.trim().toLowerCase();
    return norm === '1' || norm === 'true';
  }
  return false;
}

function parseSearchParamsInput(url: string): GenerateGuidePdfInput {
  const { searchParams } = new URL(url);
  const modeRaw = searchParams.get('mode');
  const langRaw = searchParams.get('lang');

  return {
    mode: (modeRaw ? modeRaw.trim() : 'full') as PdfGuideMode,
    lang: (langRaw ? langRaw.trim() : 'es') as Lang,
    districts: parseListFromSearchParams(searchParams, 'districts') as BarcelonaDistrictId[],
    services: parseListFromSearchParams(searchParams, 'services') as ServiceCategory[],
    women: parseBooleanFlag(searchParams.get('women')),
    pets: parseBooleanFlag(searchParams.get('pets')),
    openNow: parseBooleanFlag(searchParams.get('openNow')),
    q: searchParams.get('q') ?? undefined,
    ids: parseListFromSearchParams(searchParams, 'ids'),
  };
}

function parseBodyInput(body: unknown): GenerateGuidePdfInput {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new ValidationError('El cuerpo JSON debe ser un objeto');
  }
  const obj = body as Record<string, unknown>;
  return {
    mode: (typeof obj.mode === 'string' && obj.mode.trim() ? obj.mode.trim() : 'full') as PdfGuideMode,
    lang: (typeof obj.lang === 'string' && obj.lang.trim() ? obj.lang.trim() : 'es') as Lang,
    districts: parseListFromBody(obj.districts, 'districts') as BarcelonaDistrictId[],
    services: parseListFromBody(obj.services, 'services') as ServiceCategory[],
    women: parseBooleanFlag(obj.women),
    pets: parseBooleanFlag(obj.pets),
    openNow: parseBooleanFlag(obj.openNow),
    q: typeof obj.q === 'string' ? obj.q : undefined,
    ids: parseListFromBody(obj.ids, 'ids'),
  };
}

async function handlePdfGeneration(input: GenerateGuidePdfInput): Promise<NextResponse> {
  const container = getFrontofficeContainer();
  const pdfBuffer = await container.generateGuidePdfUseCase.execute(input);

  return new NextResponse(new Uint8Array(pdfBuffer), {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'attachment; filename="guia-arrels-barcelona.pdf"',
      'Content-Length': String(pdfBuffer.length),
      'Cache-Control': 'no-store',
    },
  });
}

function handlePdfError(error: unknown): NextResponse {
  if (error instanceof DomainError) {
    return NextResponse.json(
      { error: error.message, code: error.code },
      { status: error.statusCode }
    );
  }
  return NextResponse.json(
    { error: 'Error al generar el PDF de la guía' },
    { status: 500 }
  );
}

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const input = parseSearchParamsInput(request.url);
    return await handlePdfGeneration(input);
  } catch (error) {
    return handlePdfError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ValidationError('Cuerpo JSON inválido');
    }
    const input = parseBodyInput(body);
    return await handlePdfGeneration(input);
  } catch (error) {
    return handlePdfError(error);
  }
}
