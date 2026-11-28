import type {
  PublicCatalog,
  PublicCenter,
  PublicService,
} from '@/backend/catalog/domain/types';
import { getDistrictName } from '@/backend/shared/domain/value-objects/District';
import type { ServiceCategory } from '@/backend/shared/domain/value-objects/Policies';
import { isServiceOpenAt } from '@/backend/shared/domain/value-objects/Schedule';
import { CATEGORY_LABELS } from '@/lib/i18n/translations';
import type { FrontofficeFilterState } from './url-filters';

export interface FilteredCatalogResult {
  centers: PublicCenter[];
  socialServices: PublicCenter[];
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function isCenterOpenNow(
  center: PublicCenter,
  now: Date = new Date()
): boolean | null {
  let sawFalse = false;
  for (const service of center.services) {
    const open = isServiceOpenAt(service.schedule, now);
    if (open === true) return true;
    if (open === false) sawFalse = true;
  }
  return sawFalse ? false : null;
}

export function centerSupportsWomen(center: PublicCenter): boolean {
  return center.services.some((s) => s.womenPolicy !== 'none');
}

export function centerSupportsPets(center: PublicCenter): boolean {
  return center.services.some((s) => s.petPolicy !== 'not_allowed');
}

function matchesSearchQuery(center: PublicCenter, normalizedQuery: string): boolean {
  if (!normalizedQuery) return true;
  const parts = [
    center.name,
    center.address,
    center.district,
    getDistrictName(center.district),
    center.publicTransport ?? '',
    ...center.services.flatMap((s) => [
      s.name ?? '',
      s.category,
      CATEGORY_LABELS.es[s.category],
      CATEGORY_LABELS.ca[s.category],
      ...s.subServices,
      s.publicNotes ?? '',
    ]),
  ];
  return normalizeText(parts.join(' ')).includes(normalizedQuery);
}

function matchesServiceCriteria(
  service: PublicService,
  serviceSet: Set<ServiceCategory> | null,
  women: boolean,
  pets: boolean,
  openNow: boolean,
  now: Date
): boolean {
  if (serviceSet && !serviceSet.has(service.category)) {
    return false;
  }
  if (women && service.womenPolicy === 'none') {
    return false;
  }
  if (pets && service.petPolicy === 'not_allowed') {
    return false;
  }
  if (openNow && isServiceOpenAt(service.schedule, now) !== true) {
    return false;
  }
  return true;
}

/**
 * Filtra localmente el catálogo público manteniendo siempre intacto el bloque Servicios Sociales (SIS/SAIER/CUESB).
 */
export function filterPublicCatalog(
  catalog: PublicCatalog | null,
  filters: FrontofficeFilterState,
  now: Date = new Date()
): FilteredCatalogResult {
  if (!catalog) {
    return { centers: [], socialServices: [] };
  }

  const socialServices = catalog.socialServices ?? [];
  const districtSet = filters.districts.length > 0 ? new Set(filters.districts) : null;
  const serviceSet = filters.services.length > 0 ? new Set(filters.services) : null;
  const hasServiceCriteria = Boolean(
    serviceSet || filters.women || filters.pets || filters.openNow
  );
  const normalizedQuery = normalizeText(filters.q);

  const centers = (catalog.centers ?? []).filter((center) => {
    if (center.socialServicesBlock !== 'none') {
      return false;
    }

    if (districtSet) {
      const locationMatch = center.services.some((s) =>
        (s.locations ?? []).some((loc) => loc.district && districtSet.has(loc.district))
      );
      if (!districtSet.has(center.district) && !locationMatch) {
        return false;
      }
    }

    if (!matchesSearchQuery(center, normalizedQuery)) {
      return false;
    }

    if (hasServiceCriteria) {
      return center.services.some((service) =>
        matchesServiceCriteria(
          service,
          serviceSet,
          filters.women,
          filters.pets,
          filters.openNow,
          now
        )
      );
    }

    return true;
  });

  return {
    centers,
    socialServices,
  };
}
