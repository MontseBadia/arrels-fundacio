import {
  BARCELONA_DISTRICTS,
  type BarcelonaDistrictId,
} from '@/backend/shared/domain/value-objects/District';
import {
  SERVICE_CATEGORIES,
  type Lang,
  type ServiceCategory,
} from '@/backend/shared/domain/value-objects/Policies';

export type FrontofficeView = 'map' | 'list';

export interface FrontofficeFilterState {
  lang: Lang;
  q: string;
  districts: BarcelonaDistrictId[];
  services: ServiceCategory[];
  women: boolean;
  pets: boolean;
  openNow: boolean;
  view: FrontofficeView;
  selected: string[];
}

export const DEFAULT_FILTER_STATE: FrontofficeFilterState = {
  lang: 'es',
  q: '',
  districts: [],
  services: [],
  women: false,
  pets: false,
  openNow: false,
  view: 'map',
  selected: [],
};

const VALID_DISTRICT_SET = new Set<BarcelonaDistrictId>(BARCELONA_DISTRICTS.map((d) => d.id));
const VALID_SERVICE_SET = new Set<ServiceCategory>(SERVICE_CATEGORIES);

function parseCsvList(params: URLSearchParams, key: string): string[] {
  const all = params.getAll(key);
  if (all.length === 0) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of all) {
    for (const item of raw.split(',')) {
      const trimmed = item.trim();
      if (trimmed && !seen.has(trimmed)) {
        seen.add(trimmed);
        result.push(trimmed);
      }
    }
  }
  return result;
}

function parseBoolParam(raw: string | null): boolean {
  if (!raw) return false;
  const v = raw.trim().toLowerCase();
  return v === '1' || v === 'true';
}

export function parseFiltersFromSearchParams(
  input: URLSearchParams | string
): FrontofficeFilterState {
  const params =
    typeof input === 'string'
      ? new URLSearchParams(input.startsWith('?') ? input.slice(1) : input)
      : input;

  const langParam = params.get('lang')?.trim().toLowerCase();
  const lang: Lang = langParam === 'ca' || langParam === 'en' ? langParam : 'es';

  const viewParam = params.get('view')?.trim().toLowerCase();
  const view: FrontofficeView = viewParam === 'list' ? 'list' : 'map';

  const districts = parseCsvList(params, 'districts').filter((d): d is BarcelonaDistrictId =>
    VALID_DISTRICT_SET.has(d as BarcelonaDistrictId)
  );

  const services = parseCsvList(params, 'services').filter((s): s is ServiceCategory =>
    VALID_SERVICE_SET.has(s as ServiceCategory)
  );

  const selected = parseCsvList(params, 'selected');

  return {
    lang,
    q: params.get('q') ?? '',
    districts,
    services,
    women: parseBoolParam(params.get('women')),
    pets: parseBoolParam(params.get('pets')),
    openNow: parseBoolParam(params.get('openNow')),
    view,
    selected,
  };
}

export function serializeFiltersToSearchParams(
  state: FrontofficeFilterState
): URLSearchParams {
  const params = new URLSearchParams();

  if (state.lang !== 'es') {
    params.set('lang', state.lang);
  }
  if (state.q.trim()) {
    params.set('q', state.q.trim());
  }
  if (state.districts.length > 0) {
    params.set('districts', Array.from(new Set(state.districts)).join(','));
  }
  if (state.services.length > 0) {
    params.set('services', Array.from(new Set(state.services)).join(','));
  }
  if (state.women) {
    params.set('women', '1');
  }
  if (state.pets) {
    params.set('pets', '1');
  }
  if (state.openNow) {
    params.set('openNow', '1');
  }
  if (state.view !== 'map') {
    params.set('view', state.view);
  }
  if (state.selected.length > 0) {
    params.set('selected', Array.from(new Set(state.selected)).join(','));
  }

  return params;
}

export function buildFilteredUrl(pathname: string, state: FrontofficeFilterState): string {
  const qs = serializeFiltersToSearchParams(state).toString();
  return qs ? `${pathname}?${qs}` : pathname;
}

export function buildPdfApiUrl(
  mode: 'full' | 'filtered' | 'selected',
  state: FrontofficeFilterState
): string {
  const params = new URLSearchParams();
  params.set('mode', mode);
  params.set('lang', state.lang);

  if (mode === 'filtered') {
    if (state.districts.length > 0) {
      params.set('districts', state.districts.join(','));
    }
    if (state.services.length > 0) {
      params.set('services', state.services.join(','));
    }
    if (state.women) params.set('women', '1');
    if (state.pets) params.set('pets', '1');
    if (state.openNow) params.set('openNow', '1');
    if (state.q.trim()) params.set('q', state.q.trim());
  } else if (mode === 'selected') {
    if (state.selected.length > 0) {
      params.set('ids', state.selected.join(','));
    }
  }

  return `/api/public/pdf?${params.toString()}`;
}

export function hasActiveFilters(state: FrontofficeFilterState): boolean {
  return Boolean(
    state.q.trim() ||
      state.districts.length > 0 ||
      state.services.length > 0 ||
      state.women ||
      state.pets ||
      state.openNow
  );
}
