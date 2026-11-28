import { describe, expect, it } from 'vitest';
import type { PublicCatalog, PublicCenter } from '@/backend/catalog/domain/types';
import { BARCELONA_DISTRICTS, type BarcelonaDistrictId } from '@/backend/shared/domain/value-objects/District';
import type { ServiceCategory } from '@/backend/shared/domain/value-objects/Policies';
import { filterPublicCatalog } from '@/lib/frontoffice/catalog-filter';
import {
  buildFilteredUrl,
  buildPdfApiUrl,
  clearAllFilters,
  clearFilter,
  countActiveFilters,
  DEFAULT_FILTER_STATE,
  parseFiltersFromSearchParams,
  serializeFiltersToSearchParams,
  toggleFilterValue,
  toggleListValue,
  type FrontofficeFilterState,
} from '@/lib/frontoffice/url-filters';

function center(
  id: string,
  district: BarcelonaDistrictId,
  category: ServiceCategory,
  opts: { women?: boolean; pets?: boolean; mondayMorning?: boolean } = {}
): PublicCenter {
  return {
    id,
    name: id,
    address: 'Carrer Test 1',
    city: 'Barcelona',
    latitude: 41.38,
    longitude: 2.17,
    district,
    socialServicesBlock: 'none',
    services: [
      {
        id: `srv-${id}`,
        category,
        subServices: [],
        schedule: {
          is24h: false,
          slots: [
            opts.mondayMorning
              ? { day: 'mon', open: '09:00', close: '14:00' }
              : { day: 'tue', open: '18:00', close: '20:00' },
          ],
        },
        appointmentPolicy: 'none',
        womenPolicy: opts.women ? 'separate_space_or_hours' : 'none',
        petPolicy: opts.pets ? 'wait_outside' : 'not_allowed',
      },
    ],
  } as PublicCenter;
}

function catalog(): PublicCatalog {
  const sis = {
    id: 'ctr-sis',
    name: 'SIS',
    address: 'Carrer Aragó 420',
    city: 'Barcelona',
    latitude: 41.399,
    longitude: 2.178,
    district: 'eixample',
    socialServicesBlock: 'SIS',
    services: [],
  } as unknown as PublicCenter;
  return {
    version: 'v1',
    generatedAt: '2026-11-28T10:00:00Z',
    districts: BARCELONA_DISTRICTS.map((d) => ({ id: d.id, name: d.name })),
    centers: [
      center('cv-higiene', 'ciutat-vella', 'higiene', { women: true, pets: true, mondayMorning: true }),
      center('cv-dormir', 'ciutat-vella', 'dormir', { pets: true }),
      center('eix-alim', 'eixample', 'alimentacion', { women: true, mondayMorning: true }),
      center('sants-higiene', 'sants-montjuic', 'higiene'),
      sis,
    ],
    socialServices: [sis],
  };
}

const MON_MORNING = new Date('2026-11-30T09:30:00Z'); // lunes 10:30 Europe/Madrid

function ids(filters: Partial<FrontofficeFilterState>): string[] {
  return filterPublicCatalog(catalog(), { ...DEFAULT_FILTER_STATE, ...filters }, MON_MORNING)
    .centers.map((c) => c.id)
    .sort();
}

describe('Filtros multiselección del frontoffice', () => {
  it('URL: parsea listas separadas por comas, parámetros repetidos y URLs antiguas de un solo valor', () => {
    // URL antigua de un solo valor: sigue funcionando
    const legacy = parseFiltersFromSearchParams('?services=higiene&districts=eixample');
    expect(legacy.services).toEqual(['higiene']);
    expect(legacy.districts).toEqual(['eixample']);

    // Comas
    const csv = parseFiltersFromSearchParams('services=higiene,dormir&districts=ciutat-vella,eixample');
    expect(csv.services).toEqual(['higiene', 'dormir']);
    expect(csv.districts).toEqual(['ciutat-vella', 'eixample']);

    // Parámetros repetidos, mezcla, duplicados, espacios y valores inválidos
    const repeated = parseFiltersFromSearchParams(
      'services=higiene&services=dormir, higiene&services=inventado&districts=eixample&districts=atlantida'
    );
    expect(repeated.services).toEqual(['higiene', 'dormir']);
    expect(repeated.districts).toEqual(['eixample']);

    // Comas codificadas (%2C) también valen
    expect(parseFiltersFromSearchParams('services=higiene%2Cdormir').services).toEqual(['higiene', 'dormir']);
  });

  it('URL: serializa varios valores separados por comas y hace round-trip', () => {
    const state: FrontofficeFilterState = {
      ...DEFAULT_FILTER_STATE,
      services: ['higiene', 'dormir', 'higiene'],
      districts: ['ciutat-vella', 'eixample'],
      women: true,
      openNow: true,
    };
    const params = serializeFiltersToSearchParams(state);
    expect(params.get('services')).toBe('higiene,dormir');
    expect(params.get('districts')).toBe('ciutat-vella,eixample');
    expect(params.getAll('services')).toHaveLength(1);

    const url = buildFilteredUrl('/', state);
    expect(url).toContain('services=higiene,dormir');
    expect(buildFilteredUrl('/', { ...state, q: 'a,b' })).toContain('q=a,b');
    expect(parseFiltersFromSearchParams(buildFilteredUrl('/', { ...state, q: 'a,b' }).split('?')[1]).q).toBe('a,b');
    const back = parseFiltersFromSearchParams(url.split('?')[1]);
    expect(back.services).toEqual(['higiene', 'dormir']);
    expect(back.districts).toEqual(['ciutat-vella', 'eixample']);
    expect(back.women).toBe(true);
    expect(back.openNow).toBe(true);
    expect(back.pets).toBe(false);

    // El PDF filtrado recibe los mismos valores múltiples
    const pdf = new URL(buildPdfApiUrl('filtered', state), 'http://x');
    expect(pdf.searchParams.get('services')?.split(',')).toEqual(expect.arrayContaining(['higiene', 'dormir']));
    expect(pdf.searchParams.get('districts')).toBe('ciutat-vella,eixample');
    expect(pdf.searchParams.get('women')).toBe('1');
    expect(pdf.searchParams.get('openNow')).toBe('1');
  });

  it('helpers: alternar valores, limpiar un filtro, limpiar todo y contar activos', () => {
    expect(toggleListValue(['a', 'b'], 'c')).toEqual(['a', 'b', 'c']);
    expect(toggleListValue(['a', 'b'], 'a')).toEqual(['b']);

    let s = toggleFilterValue(DEFAULT_FILTER_STATE, 'services', 'higiene');
    s = toggleFilterValue(s, 'services', 'dormir');
    s = toggleFilterValue(s, 'districts', 'eixample');
    s = { ...s, women: true, q: 'dutxes', lang: 'ca', view: 'list' };
    expect(s.services).toEqual(['higiene', 'dormir']);
    expect(countActiveFilters(s)).toBe(5);

    const noServices = clearFilter(s, 'services');
    expect(noServices.services).toEqual([]);
    expect(noServices.districts).toEqual(['eixample']);
    expect(clearFilter(s, 'women').women).toBe(false);
    expect(clearFilter(s, 'q').q).toBe('');

    const cleared = clearAllFilters(s);
    expect(countActiveFilters(cleared)).toBe(0);
    expect(cleared.lang).toBe('ca');
    expect(cleared.view).toBe('list');
  });

  it('semántica: OR dentro de un filtro, AND entre filtros, Servicios Sociales siempre visible', () => {
    // OR entre temas
    expect(ids({ services: ['higiene'] })).toEqual(['cv-higiene', 'sants-higiene']);
    expect(ids({ services: ['higiene', 'alimentacion'] })).toEqual(['cv-higiene', 'eix-alim', 'sants-higiene']);

    // OR entre distritos
    expect(ids({ districts: ['ciutat-vella', 'eixample'] })).toEqual(['cv-dormir', 'cv-higiene', 'eix-alim']);

    // AND entre temas y distritos
    expect(ids({ services: ['higiene', 'alimentacion'], districts: ['ciutat-vella', 'sants-montjuic'] })).toEqual([
      'cv-higiene',
      'sants-higiene',
    ]);

    // Interruptores combinables entre sí (AND) y con listas
    expect(ids({ women: true })).toEqual(['cv-higiene', 'eix-alim']);
    expect(ids({ women: true, pets: true })).toEqual(['cv-higiene']);
    expect(ids({ openNow: true, services: ['higiene', 'dormir', 'alimentacion'] })).toEqual(['cv-higiene', 'eix-alim']);
    expect(ids({ openNow: true, women: true, districts: ['eixample'] })).toEqual(['eix-alim']);

    // Sin coincidencias: el bloque de Servicios Sociales sigue intacto y nunca entra en la lista normal
    const none = filterPublicCatalog(
      catalog(),
      { ...DEFAULT_FILTER_STATE, services: ['consigna', 'dormir'], districts: ['eixample'] },
      MON_MORNING
    );
    expect(none.centers).toEqual([]);
    expect(none.socialServices.map((c) => c.id)).toEqual(['ctr-sis']);
  });
});
