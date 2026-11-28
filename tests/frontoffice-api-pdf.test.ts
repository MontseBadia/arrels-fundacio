import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { GET as getCatalogRoute } from '@/app/api/public/catalog/route';
import {
  GET as getPdfRoute,
  POST as postPdfRoute,
} from '@/app/api/public/pdf/route';
import { GenerateGuidePdfUseCase } from '@/backend/catalog/application/frontoffice/GenerateGuidePdfUseCase';
import { ImportLegacyExcelUseCase } from '@/backend/catalog/application/import/ImportLegacyExcelUseCase';
import type { PdfGuideRequest } from '@/backend/catalog/domain/ports/PdfGeneratorPort';
import type { Center, PublicCatalog } from '@/backend/catalog/domain/types';
import { XlsxSpreadsheetReader } from '@/backend/infrastructure/excel/XlsxSpreadsheetReader';
import { createFrontofficeContainer } from '@/backend/infrastructure/frontoffice-container';
import { PdfKitGuideGenerator } from '@/backend/infrastructure/pdf/PdfKitGuideGenerator';
import { SqliteCenterRepository } from '@/backend/infrastructure/persistence/sqlite/SqliteCenterRepository';
import {
  closeSqliteDb,
  createIsolatedMemoryDb,
  getSqliteDb,
} from '@/backend/infrastructure/persistence/sqlite/SqliteConnection';
import { SqliteRevisionRepository } from '@/backend/infrastructure/persistence/sqlite/SqliteRevisionRepository';
import { SqliteSnapshotRepository } from '@/backend/infrastructure/persistence/sqlite/SqliteSnapshotRepository';

function extractPdfText(buf: Buffer): string {
  const raw = buf.toString('latin1');
  const lines: string[] = [];
  const tjArrayRegex = /\[([^\]]+)\]\s*TJ/g;
  let match: RegExpExecArray | null;
  while ((match = tjArrayRegex.exec(raw)) !== null) {
    const hexTokens = match[1].match(/<([0-9a-fA-F]+)>/g) ?? [];
    const text = hexTokens
      .map((token) => Buffer.from(token.slice(1, -1), 'hex').toString('latin1'))
      .join('');
    if (text) lines.push(text);
  }
  const tjSingleRegex = /<([0-9a-fA-F]+)>\s*Tj/g;
  while ((match = tjSingleRegex.exec(raw)) !== null) {
    lines.push(Buffer.from(match[1], 'hex').toString('latin1'));
  }
  return lines.join('\n');
}

function buildSeedCenters(): Array<{ center: Center; internal: Record<string, string> }> {
  const now = '2026-11-28T10:00:00.000Z';
  return [
    {
      center: {
        id: 'ctr-raval-duchas',
        name: 'Centre Raval Dutxes',
        address: 'Carrer Riereta 24',
        postalCode: '08001',
        city: 'Barcelona',
        latitude: 41.3778,
        longitude: 2.1686,
        district: 'ciutat-vella',
        publicTransport: 'Metro L2/L3 Paral·lel · Bus D20',
        publicPhone: '930111222',
        socialServicesBlock: 'none',
        status: 'active',
        lastReviewedAt: now,
        services: [
          {
            id: 'srv-raval-higiene',
            category: 'higiene',
            subServices: ['Duchas', 'Ropero'],
            accessType: 'direct_access',
            status: 'active',
            schedule: {
              is24h: false,
              slots: [{ day: 'mon', open: '09:00', close: '14:00' }],
            },
            appointmentPolicy: 'none',
            womenPolicy: 'separate_space_or_hours',
            womenNotes: 'Turno de mujeres de 11:00 a 12:30',
            petPolicy: 'wait_outside',
            petNotes: 'Espacio con anclaje en la puerta',
          },
          {
            id: 'srv-raval-referral',
            category: 'dormir',
            subServices: ['Albergue nocturno'],
            accessType: 'referral_required',
            status: 'active',
            schedule: { is24h: true, slots: [] },
            appointmentPolicy: 'phone_or_web',
            womenPolicy: 'none',
            petPolicy: 'not_allowed',
          },
        ],
      },
      internal: {
        callerName: 'Voluntari Intern Secret',
        contactName: 'Persona Interna Privada',
        contactEmail: 'secreto@entidad.org',
        contactPhone: '600999888',
        internalNotes: 'Nota confidencial no publicable',
      },
    },
    {
      center: {
        id: 'ctr-eixample-menjador',
        name: 'Menjador Eixample',
        address: 'Carrer Consell de Cent 180',
        postalCode: '08011',
        city: 'Barcelona',
        latitude: 41.3879,
        longitude: 2.1564,
        district: 'eixample',
        publicTransport: 'Metro L1 Urgell',
        publicPhone: '930333444',
        socialServicesBlock: 'none',
        status: 'active',
        lastReviewedAt: now,
        services: [
          {
            id: 'srv-eixample-alim',
            category: 'alimentacion',
            subServices: ['Comida caliente'],
            accessType: 'direct_access',
            status: 'active',
            schedule: {
              is24h: false,
              slots: [{ day: 'tue', open: '12:00', close: '15:00' }],
            },
            appointmentPolicy: 'in_person_educator',
            womenPolicy: 'none',
            petPolicy: 'not_allowed',
          },
        ],
      },
      internal: {
        callerName: 'Tecnic Arrels',
        internalNotes: 'Observación interna',
      },
    },
    {
      center: {
        id: 'ctr-inactivo',
        name: 'Centro Inactivo Oculto',
        address: 'Carrer Fals 99',
        city: 'Barcelona',
        latitude: 41.39,
        longitude: 2.17,
        district: 'eixample',
        socialServicesBlock: 'none',
        status: 'inactive',
        services: [
          {
            id: 'srv-inact-1',
            category: 'descansar',
            subServices: ['Sala'],
            accessType: 'direct_access',
            status: 'active',
            schedule: { is24h: true, slots: [] },
            appointmentPolicy: 'none',
            womenPolicy: 'none',
            petPolicy: 'not_allowed',
          },
        ],
      },
      internal: {},
    },
    {
      center: {
        id: 'ctr-sis-bcn',
        name: 'SIS Servei Insercio Social',
        address: 'Carrer Aragó 420',
        city: 'Barcelona',
        latitude: 41.399,
        longitude: 2.178,
        district: 'eixample',
        publicPhone: '932564100',
        socialServicesBlock: 'SIS',
        status: 'active',
        lastReviewedAt: now,
        services: [],
      },
      internal: {
        contactEmail: 'sis-interno@bcn.cat',
      },
    },
    {
      center: {
        id: 'ctr-saier-bcn',
        name: 'SAIER Atencio Immigrants',
        address: 'Carrer Tarragona 141',
        city: 'Barcelona',
        latitude: 41.3779,
        longitude: 2.145,
        district: 'sants-montjuic',
        publicPhone: '931532800',
        socialServicesBlock: 'SAIER',
        status: 'active',
        lastReviewedAt: now,
        services: [
          {
            id: 'srv-saier-asesor',
            category: 'asesoramiento',
            subServices: ['Acogida jurídica'],
            accessType: 'direct_access',
            status: 'active',
            schedule: {
              is24h: false,
              slots: [{ day: 'mon', open: '09:00', close: '14:00' }],
            },
            appointmentPolicy: 'phone_or_web',
            womenPolicy: 'none',
            petPolicy: 'not_allowed',
          },
        ],
      },
      internal: {},
    },
    {
      center: {
        id: 'ctr-cuesb-bcn',
        name: 'CUESB Urgencies Socials',
        address: 'Carrer Llacuna 25',
        city: 'Barcelona',
        latitude: 41.3991,
        longitude: 2.2014,
        district: 'sant-marti',
        publicPhone: '900703030',
        socialServicesBlock: 'CUESB',
        status: 'active',
        lastReviewedAt: now,
        services: [
          {
            id: 'srv-cuesb-24h',
            category: 'otros',
            subServices: ['Urgencias sociales 24h'],
            accessType: 'direct_access',
            status: 'active',
            schedule: { is24h: true, slots: [] },
            appointmentPolicy: 'depends_on_urgency',
            womenPolicy: 'none',
            petPolicy: 'not_allowed',
          },
        ],
      },
      internal: {},
    },
  ];
}

describe('T3 · Frontoffice API pública y generador PDF B&N con mapa y QR', () => {
  const originalDbPath = process.env.DATABASE_PATH;

  beforeAll(() => {
    closeSqliteDb();
    process.env.DATABASE_PATH = ':memory:';
    const db = getSqliteDb();
    const repo = new SqliteCenterRepository(db);

    for (const item of buildSeedCenters()) {
      repo.save({
        id: item.center.id,
        status: item.center.status,
        district: item.center.district,
        socialServicesBlock: item.center.socialServicesBlock,
        published: item.center,
        internal: item.internal,
        externalEditToken: `tok-${item.center.id}`,
        lastReviewedAt: item.center.lastReviewedAt ?? null,
      });
    }
  });

  afterAll(() => {
    closeSqliteDb();
    if (originalDbPath === undefined) {
      delete process.env.DATABASE_PATH;
    } else {
      process.env.DATABASE_PATH = originalDbPath;
    }
  });

  it('Scenario: Catálogo público cumple invariantes de acceso directo, cero internos, Servicios Sociales y tamaño < 200 KB', async () => {
    const res = await getCatalogRoute(new Request('http://localhost/api/public/catalog'));
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('public, max-age=60, stale-while-revalidate=300');
    const etag = res.headers.get('etag');
    expect(etag).toBeTruthy();

    const rawText = await res.text();
    expect(Buffer.byteLength(rawText, 'utf8')).toBeLessThan(200 * 1024);

    // Ningún campo interno ni servicio con derivación obligatoria
    expect(rawText).not.toContain('referral_required');
    expect(rawText).not.toContain('callerName');
    expect(rawText).not.toContain('contactEmail');
    expect(rawText).not.toContain('contactPhone');
    expect(rawText).not.toContain('internalNotes');
    expect(rawText).not.toContain('externalEditToken');
    expect(rawText).not.toContain('Centro Inactivo Oculto');

    const catalog = JSON.parse(rawText) as PublicCatalog;
    expect(catalog.districts).toHaveLength(10);
    expect(catalog.centers.some((c) => c.id === 'ctr-raval-duchas')).toBe(true);
    const raval = catalog.centers.find((c) => c.id === 'ctr-raval-duchas')!;
    expect(raval.services).toHaveLength(1);
    expect(raval.services[0].id).toBe('srv-raval-higiene');

    const ssBlocks = catalog.socialServices.map((c) => c.socialServicesBlock);
    expect(ssBlocks).toContain('SIS');
    expect(ssBlocks).toContain('SAIER');
    expect(ssBlocks).toContain('CUESB');

    // Revalidación ETag 304
    const notModifiedRes = await getCatalogRoute(
      new Request('http://localhost/api/public/catalog', {
        headers: { 'if-none-match': etag! },
      })
    );
    expect(notModifiedRes.status).toBe(304);
  });

  it('Catálogo público sobre el Excel real importado pesa menos de 200 KB y respeta invariantes', () => {
    const memDb = createIsolatedMemoryDb();
    const centerRepo = new SqliteCenterRepository(memDb);
    const revisionRepo = new SqliteRevisionRepository(memDb);
    const snapshotRepo = new SqliteSnapshotRepository(memDb);

    new ImportLegacyExcelUseCase(
      new XlsxSpreadsheetReader(),
      centerRepo,
      revisionRepo,
      snapshotRepo
    ).execute(path.resolve(process.cwd(), 'docs', 'BDD Recursos - Guia de carrer.xlsx'));

    const container = createFrontofficeContainer(memDb);
    const catalog = container.getPublicCatalogUseCase.execute();
    const json = JSON.stringify(catalog);
    const bytes = Buffer.byteLength(json, 'utf8');

    expect(bytes).toBeLessThan(200_000);
    expect(catalog.centers.length).toBeGreaterThan(50);
    expect(catalog.socialServices.length).toBeGreaterThan(0);
    expect(json).not.toContain('referral_required');
    expect(json).not.toContain('callerName');
    expect(json).not.toContain('internalNotes');
    memDb.close();
  });

  it('Scenario: Generación de PDF en modo full incluye fecha, mapa B&N, QR estático, fichas y Servicios Sociales', async () => {
    const res = await getPdfRoute(new Request('http://localhost/api/public/pdf?mode=full&lang=es'));
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/pdf');
    expect(res.headers.get('content-disposition')).toBe(
      'attachment; filename="guia-arrels-barcelona.pdf"'
    );

    const buf = Buffer.from(await res.arrayBuffer());
    expect(buf.subarray(0, 5).toString('ascii')).toBe('%PDF-');

    const rawPdf = buf.toString('latin1');
    const text = extractPdfText(buf);
    expect(text).toContain('Arrels Fundaci');
    expect(text).toContain('#nadiedurmiendoenlacalle');
    expect(text).toContain('Generado:');
    // QR PNG embebido como objeto Image en PDFKit
    expect(rawPdf).toContain('/Subtype /Image');
    // Mapa B&N con distritos de Barcelona y marcador #1
    expect(text).toContain('CIUTAT VELLA');
    expect(text).toContain('#1');
    // Bloque Servicios Sociales y fichas
    expect(text).toContain('SIS');
    expect(text).toContain('SAIER');
    expect(text).toContain('CUESB');
    expect(text).toContain('Centre Raval Dutxes');
    expect(text).toContain('MUJERES:');
    expect(text).toContain('MASCOTAS:');
  });

  it('Scenario: Modo filtered con filtros restrictivos (0 centros) y modo selected mantienen siempre el bloque Servicios Sociales', async () => {
    // Filtro restrictivo que no coincide con ningún recurso directo
    const restrictiveRes = await getPdfRoute(
      new Request(
        'http://localhost/api/public/pdf?mode=filtered&lang=ca&districts=nou-barris&services=consigna&women=1'
      )
    );
    expect(restrictiveRes.status).toBe(200);
    expect(restrictiveRes.headers.get('content-type')).toBe('application/pdf');
    const restrictiveBuf = Buffer.from(await restrictiveRes.arrayBuffer());
    expect(restrictiveBuf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    const restrictiveText = extractPdfText(restrictiveBuf);
    expect(restrictiveText).toContain('SIS');
    expect(restrictiveText).toContain('SAIER');
    expect(restrictiveText).toContain('CUESB');
    expect(restrictiveText).toContain('#ningúdormintalcarrer');
    expect(restrictiveText).toContain("Recursos d'accés directe (0)");

    // Filtro por distrito + servicio + mujeres + mascotas que sí coincide con Centre Raval Dutxes
    const matchedRes = await getPdfRoute(
      new Request(
        'http://localhost/api/public/pdf?mode=filtered&lang=es&districts=ciutat-vella&services=higiene&women=true&pets=true'
      )
    );
    expect(matchedRes.status).toBe(200);
    const matchedText = extractPdfText(Buffer.from(await matchedRes.arrayBuffer()));
    expect(matchedText).toContain('Centre Raval Dutxes');
    expect(matchedText).not.toContain('Menjador Eixample');

    // Modo selected vía POST JSON
    const selectedRes = await postPdfRoute(
      new Request('http://localhost/api/public/pdf', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          mode: 'selected',
          lang: 'ca',
          ids: ['ctr-eixample-menjador'],
        }),
      })
    );
    expect(selectedRes.status).toBe(200);
    expect(selectedRes.headers.get('content-type')).toBe('application/pdf');
    const selectedBuf = Buffer.from(await selectedRes.arrayBuffer());
    expect(selectedBuf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    const selectedText = extractPdfText(selectedBuf);
    expect(selectedText).toContain('Menjador Eixample');
    expect(selectedText).not.toContain('Centre Raval Dutxes');
    expect(selectedText).toContain('SIS');
    expect(selectedText).toContain('SAIER');
    expect(selectedText).toContain('CUESB');
  });

  it('GenerateGuidePdfUseCase evalúa openNow con horario Europe/Madrid y valida entradas HTTP', async () => {
    const db = getSqliteDb();
    const repo = new SqliteCenterRepository(db);
    let capturedRequest: PdfGuideRequest | null = null;

    const spyGenerator = {
      async generateGuidePdf(req: PdfGuideRequest): Promise<Buffer> {
        capturedRequest = req;
        return new PdfKitGuideGenerator().generateGuidePdf(req);
      },
    };

    const useCase = new GenerateGuidePdfUseCase(
      repo,
      spyGenerator,
      'https://www.arrelsfundacio.org/es/guia-practica/'
    );

    // Lunes 10:30 Europe/Madrid (09:30 UTC): Centre Raval Dutxes está abierto (mon 09:00-14:00), Menjador Eixample cerrado (tue 12:00-15:00)
    const monMorning = new Date('2026-11-30T09:30:00Z');
    const buf = await useCase.execute({
      mode: 'filtered',
      lang: 'es',
      openNow: true,
      now: monMorning,
    });
    expect(buf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(capturedRequest).not.toBeNull();
    expect(capturedRequest!.centers.map((c) => c.id)).toEqual(['ctr-raval-duchas']);
    expect(capturedRequest!.socialServices.length).toBe(3);

    // Validación de parámetros inválidos en HTTP
    const badModeRes = await getPdfRoute(
      new Request('http://localhost/api/public/pdf?mode=invalid')
    );
    expect(badModeRes.status).toBe(400);

    const badDistrictRes = await postPdfRoute(
      new Request('http://localhost/api/public/pdf', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ mode: 'filtered', districts: ['marte'] }),
      })
    );
    expect(badDistrictRes.status).toBe(400);
  });
});
