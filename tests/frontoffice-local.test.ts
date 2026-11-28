import { describe, expect, it } from 'vitest';
import type { PublicCatalog } from '@/backend/catalog/domain/types';
import { BARCELONA_DISTRICTS } from '@/backend/shared/domain/value-objects/District';
import {
  centerSupportsPets,
  centerSupportsWomen,
  filterPublicCatalog,
  isCenterOpenNow,
} from '@/lib/frontoffice/catalog-filter';
import {
  loadCatalogOffline,
  saveCatalogOffline,
  syncPublicCatalog,
} from '@/lib/frontoffice/offline-store';
import {
  buildFilteredUrl,
  buildPdfApiUrl,
  DEFAULT_FILTER_STATE,
  hasActiveFilters,
  parseFiltersFromSearchParams,
  serializeFiltersToSearchParams,
  type FrontofficeFilterState,
} from '@/lib/frontoffice/url-filters';

function createSampleCatalog(): PublicCatalog {
  const ravalCenter = {
    id: 'ctr-raval-duchas',
    name: 'Centre Raval Dutxes',
    address: 'Carrer Riereta 24',
    city: 'Barcelona',
    latitude: 41.3778,
    longitude: 2.1686,
    district: 'ciutat-vella' as const,
    publicTransport: 'Metro L2/L3 Paral·lel',
    socialServicesBlock: 'none' as const,
    services: [
      {
        id: 'srv-raval-higiene',
        category: 'higiene' as const,
        subServices: ['Dutxes', 'Roba'],
        schedule: {
          is24h: false,
          slots: [{ day: 'mon' as const, open: '09:00', close: '14:00' }],
        },
        appointmentPolicy: 'none' as const,
        womenPolicy: 'separate_space_or_hours' as const,
        petPolicy: 'wait_outside' as const,
      },
    ],
  };

  const eixampleCenter = {
    id: 'ctr-eixample-menjador',
    name: 'Menjador Eixample',
    address: 'Carrer Consell de Cent 180',
    city: 'Barcelona',
    latitude: 41.3879,
    longitude: 2.1564,
    district: 'eixample' as const,
    publicTransport: 'Metro L1 Urgell',
    socialServicesBlock: 'none' as const,
    services: [
      {
        id: 'srv-eixample-alim',
        category: 'alimentacion' as const,
        subServices: ['Dinar calent'],
        schedule: {
          is24h: false,
          slots: [{ day: 'tue' as const, open: '12:00', close: '15:00' }],
        },
        appointmentPolicy: 'in_person_educator' as const,
        womenPolicy: 'none' as const,
        petPolicy: 'not_allowed' as const,
      },
    ],
  };

  const sisCenter = {
    id: 'ctr-sis',
    name: 'SIS Servei Inserció Social',
    address: 'Carrer Aragó 420',
    city: 'Barcelona',
    latitude: 41.399,
    longitude: 2.178,
    district: 'eixample' as const,
    publicPhone: '932564100',
    socialServicesBlock: 'SIS' as const,
    services: [],
  };

  const cuesbCenter = {
    id: 'ctr-cuesb',
    name: 'CUESB Urgències Socials',
    address: 'Carrer Llacuna 25',
    city: 'Barcelona',
    latitude: 41.3991,
    longitude: 2.2014,
    district: 'sant-marti' as const,
    publicPhone: '900703030',
    socialServicesBlock: 'CUESB' as const,
    services: [
      {
        id: 'srv-cuesb-24h',
        category: 'otros' as const,
        subServices: ['Urgències 24h'],
        schedule: { is24h: true, slots: [] },
        appointmentPolicy: 'depends_on_urgency' as const,
        womenPolicy: 'none' as const,
        petPolicy: 'not_allowed' as const,
      },
    ],
  };

  return {
    version: '2026-11-28T10:00:00Z',
    generatedAt: '2026-11-28T10:00:00Z',
    districts: BARCELONA_DISTRICTS.map((d) => ({ id: d.id, name: d.name })),
    centers: [ravalCenter, eixampleCenter, sisCenter, cuesbCenter],
    socialServices: [sisCenter, cuesbCenter],
  };
}

describe('T5 · Frontoffice PWA local-first: URL filters, filtro local y offline store', () => {
  it('url-filters realiza round-trip completo bidireccional de query params y URLs de PDF/embed', () => {
    const fullState: FrontofficeFilterState = {
      lang: 'ca',
      q: 'dutxes raval',
      districts: ['ciutat-vella', 'eixample'],
      services: ['higiene', 'alimentacion'],
      women: true,
      pets: true,
      openNow: true,
      view: 'list',
      selected: ['ctr-raval-duchas', 'ctr-eixample-menjador'],
    };

    const serialized = serializeFiltersToSearchParams(fullState);
    expect(serialized.get('lang')).toBe('ca');
    expect(serialized.get('districts')).toBe('ciutat-vella,eixample');
    expect(serialized.get('services')).toBe('higiene,alimentacion');
    expect(serialized.get('women')).toBe('1');
    expect(serialized.get('pets')).toBe('1');
    expect(serialized.get('openNow')).toBe('1');
    expect(serialized.get('view')).toBe('list');
    expect(serialized.get('selected')).toBe('ctr-raval-duchas,ctr-eixample-menjador');

    const reparsed = parseFiltersFromSearchParams(serialized.toString());
    expect(reparsed).toEqual(fullState);
    expect(hasActiveFilters(reparsed)).toBe(true);

    // Estado por defecto produce URL limpia y valores por defecto
    expect(serializeFiltersToSearchParams(DEFAULT_FILTER_STATE).toString()).toBe('');
    expect(parseFiltersFromSearchParams('')).toEqual(DEFAULT_FILTER_STATE);
    expect(hasActiveFilters(DEFAULT_FILTER_STATE)).toBe(false);

    // Inglés: lang=en se respeta y hace round-trip; valores desconocidos → 'es'
    expect(parseFiltersFromSearchParams('lang=en').lang).toBe('en');
    expect(parseFiltersFromSearchParams('lang=EN').lang).toBe('en');
    expect(parseFiltersFromSearchParams('lang=fr').lang).toBe('es');
    expect(serializeFiltersToSearchParams({ ...DEFAULT_FILTER_STATE, lang: 'en' }).get('lang')).toBe('en');
    expect(buildPdfApiUrl('full', { ...DEFAULT_FILTER_STATE, lang: 'en' })).toBe('/api/public/pdf?mode=full&lang=en');
    // Siempre en color: la URL no lleva parámetro de color
    expect(buildPdfApiUrl('full', DEFAULT_FILTER_STATE)).toBe('/api/public/pdf?mode=full&lang=es');

    // Soporta booleanos 'true' y descarta valores inválidos
    const sanitized = parseFiltersFromSearchParams(
      'districts=ciutat-vella,inventado&services=higiene,invalido&women=true&pets=1&openNow=true'
    );
    expect(sanitized.districts).toEqual(['ciutat-vella']);
    expect(sanitized.services).toEqual(['higiene']);
    expect(sanitized.women).toBe(true);
    expect(sanitized.pets).toBe(true);
    expect(sanitized.openNow).toBe(true);

    // URLs de embed y API PDF
    expect(buildFilteredUrl('/embed', fullState)).toContain('/embed?');
    expect(buildPdfApiUrl('full', fullState)).toBe('/api/public/pdf?mode=full&lang=ca');
    expect(buildPdfApiUrl('selected', fullState)).toContain(
      'ids=ctr-raval-duchas%2Cctr-eixample-menjador'
    );
    expect(buildPdfApiUrl('filtered', fullState)).toContain('districts=ciutat-vella%2Ceixample');
  });

  it('Scenario: Filtra localmente por distrito, servicio, mujeres, mascotas y Abierto ahora manteniendo Servicios Sociales siempre visible', () => {
    const catalog = createSampleCatalog();
    const monMorning = new Date('2026-11-30T09:30:00Z'); // Lunes 10:30 Europe/Madrid
    const sunNoon = new Date('2026-11-29T11:00:00Z'); // Domingo 12:00 Europe/Madrid

    // Filtro: Ciutat Vella + higiene + mujeres + mascotas + abierto ahora (lunes 10:30)
    const matching = filterPublicCatalog(
      catalog,
      {
        ...DEFAULT_FILTER_STATE,
        districts: ['ciutat-vella'],
        services: ['higiene'],
        women: true,
        pets: true,
        openNow: true,
      },
      monMorning
    );

    expect(matching.centers.map((c) => c.id)).toEqual(['ctr-raval-duchas']);
    expect(matching.socialServices.map((c) => c.socialServicesBlock)).toEqual(['SIS', 'CUESB']);

    // En domingo a las 12:00, openNow excluye ambos centros regulares, pero Servicios Sociales sigue intacto
    const closedMoment = filterPublicCatalog(
      catalog,
      {
        ...DEFAULT_FILTER_STATE,
        openNow: true,
      },
      sunNoon
    );
    expect(closedMoment.centers).toHaveLength(0);
    expect(closedMoment.socialServices).toHaveLength(2);

    // Búsqueda de texto insensible a tildes y mayúsculas
    const byQuery = filterPublicCatalog(
      catalog,
      {
        ...DEFAULT_FILTER_STATE,
        q: 'menjador',
      },
      monMorning
    );
    expect(byQuery.centers.map((c) => c.id)).toEqual(['ctr-eixample-menjador']);
    expect(byQuery.socialServices).toHaveLength(2);

    // Helpers de indicadores locales
    const raval = catalog.centers[0];
    const eixample = catalog.centers[1];
    expect(isCenterOpenNow(raval, monMorning)).toBe(true);
    expect(isCenterOpenNow(raval, sunNoon)).toBe(false);
    expect(centerSupportsWomen(raval)).toBe(true);
    expect(centerSupportsWomen(eixample)).toBe(false);
    expect(centerSupportsPets(raval)).toBe(true);
    expect(centerSupportsPets(eixample)).toBe(false);
  });

  it('Scenario: offline-store guarda catálogo localmente y permite seguir operando tras perder la conexión', async () => {
    const catalog = createSampleCatalog();
    await saveCatalogOffline(catalog, '2026-11-28T11:00:00.000Z');

    const loaded = await loadCatalogOffline();
    expect(loaded).not.toBeNull();
    expect(loaded?.catalog.centers).toHaveLength(4);
    expect(loaded?.syncedAt).toBe('2026-11-28T11:00:00.000Z');

    // Simular fallo de red (navegador offline)
    const failingFetch = (async () => {
      throw new TypeError('Failed to fetch');
    }) as unknown as typeof fetch;

    const offlineSync = await syncPublicCatalog(failingFetch);
    expect(offlineSync.fromCache).toBe(true);
    expect(offlineSync.snapshot.catalog.socialServices).toHaveLength(2);
  });
});
