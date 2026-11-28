import type { CenterRepository } from '@/backend/catalog/domain/ports/CenterRepository';
import type { PdfGeneratorPort } from '@/backend/catalog/domain/ports/PdfGeneratorPort';
import type { PublicCenter, PublicService } from '@/backend/catalog/domain/types';
import { ValidationError } from '@/backend/shared/domain/errors/DomainError';
import {
  BARCELONA_DISTRICTS,
  getDistrictName,
  type BarcelonaDistrictId,
} from '@/backend/shared/domain/value-objects/District';
import {
  SERVICE_CATEGORIES,
  type Lang,
  type ServiceCategory,
} from '@/backend/shared/domain/value-objects/Policies';
import { isServiceOpenAt } from '@/backend/shared/domain/value-objects/Schedule';

export type PdfGuideMode = 'full' | 'filtered' | 'selected';

export interface GenerateGuidePdfInput {
  mode?: PdfGuideMode;
  lang?: Lang;
  districts?: BarcelonaDistrictId[];
  services?: ServiceCategory[];
  women?: boolean;
  pets?: boolean;
  openNow?: boolean;
  q?: string;
  ids?: string[];
  now?: Date;
}

const VALID_MODES = new Set<PdfGuideMode>(['full', 'filtered', 'selected']);
const VALID_LANGS = new Set<Lang>(['ca', 'es', 'en']);
const VALID_DISTRICTS = new Set<BarcelonaDistrictId>(BARCELONA_DISTRICTS.map((d) => d.id));
const VALID_CATEGORIES = new Set<ServiceCategory>(SERVICE_CATEGORIES);

const CATEGORY_FILTER_LABELS: Record<Lang, Record<ServiceCategory, string>> = {
  es: {
    dormir: 'Dormir',
    descansar: 'Descansar',
    alimentacion: 'Alimentación',
    higiene: 'Higiene y duchas',
    consigna: 'Consigna',
    asesoramiento: 'Asesoramiento',
    insercion_laboral: 'Inserción laboral',
    drogodependencias: 'Drogodependencias',
    atencion_sanitaria: 'Atención sanitaria',
    otros: 'Otros servicios',
  },
  ca: {
    dormir: 'Dormir',
    descansar: 'Descansar',
    alimentacion: 'Alimentació',
    higiene: 'Higiene i dutxes',
    consigna: 'Consigna',
    asesoramiento: 'Assessorament',
    insercion_laboral: 'Inserció laboral',
    drogodependencias: 'Drogodependències',
    atencion_sanitaria: 'Atenció sanitària',
    otros: 'Altres serveis',
  },
  en: {
    dormir: 'Sleeping',
    descansar: 'Resting',
    alimentacion: 'Food',
    higiene: 'Showers and hygiene',
    consigna: 'Storing your things',
    asesoramiento: 'Advice and rights',
    insercion_laboral: 'Finding work',
    drogodependencias: 'If you use drugs',
    atencion_sanitaria: 'Health',
    otros: 'Other services',
  },
};

const SUMMARY_COPY: Record<
  Lang,
  {
    full: string;
    selected: string;
    filteredAll: string;
    districts: string;
    services: string;
    women: string;
    pets: string;
    openNow: string;
    search: string;
  }
> = {
  es: {
    full: 'Guía completa',
    selected: 'Lugares elegidos',
    filteredAll: 'Guía filtrada',
    districts: 'Distritos',
    services: 'Temas',
    women: 'Para mujeres',
    pets: 'Con animales',
    openNow: 'Abierto al generar',
    search: 'Búsqueda',
  },
  ca: {
    full: 'Guia completa',
    selected: 'Llocs escollits',
    filteredAll: 'Guia filtrada',
    districts: 'Districtes',
    services: 'Temes',
    women: 'Per a dones',
    pets: 'Amb animals',
    openNow: 'Obert en generar-la',
    search: 'Cerca',
  },
  en: {
    full: 'Full guide',
    selected: 'Chosen places',
    filteredAll: 'Filtered guide',
    districts: 'Districts',
    services: 'Topics',
    women: 'For women',
    pets: 'With pets',
    openNow: 'Open when printed',
    search: 'Search',
  },
};

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function matchesTextQuery(center: PublicCenter, normalizedQuery: string): boolean {
  if (!normalizedQuery) return true;
  const tokens = [
    center.name,
    center.address,
    center.district,
    getDistrictName(center.district),
    center.publicTransport ?? '',
    ...center.services.flatMap((s) => [
      s.name ?? '',
      s.category,
      CATEGORY_FILTER_LABELS.es[s.category],
      CATEGORY_FILTER_LABELS.ca[s.category],
      CATEGORY_FILTER_LABELS.en[s.category],
      ...s.subServices,
      s.publicNotes ?? '',
    ]),
  ];
  const haystack = normalizeText(tokens.join(' '));
  return haystack.includes(normalizedQuery);
}

function matchesServiceFilters(
  service: PublicService,
  servicesSet: Set<ServiceCategory> | null,
  women: boolean,
  pets: boolean,
  openNow: boolean,
  now: Date,
): boolean {
  if (servicesSet && !servicesSet.has(service.category)) {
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

function buildFilterSummary(mode: PdfGuideMode, lang: Lang, input: GenerateGuidePdfInput): string {
  const copy = SUMMARY_COPY[lang];
  if (mode === 'full') return copy.full;
  if (mode === 'selected') return copy.selected;

  const parts: string[] = [];
  if (input.districts && input.districts.length > 0) {
    parts.push(`${copy.districts}: ${input.districts.map((d) => getDistrictName(d)).join(', ')}`);
  }
  if (input.services && input.services.length > 0) {
    parts.push(`${copy.services}: ${input.services.map((s) => CATEGORY_FILTER_LABELS[lang][s]).join(', ')}`);
  }
  if (input.women) parts.push(copy.women);
  if (input.pets) parts.push(copy.pets);
  if (input.openNow) parts.push(copy.openNow);
  if (input.q && input.q.trim()) parts.push(`${copy.search}: "${input.q.trim()}"`);

  return parts.length === 0 ? copy.filteredAll : parts.join(' · ');
}

/**
 * Caso de uso para generar la guía imprimible en PDF (en color) garantizando la inclusión permanente del bloque de Servicios Sociales.
 */
export class GenerateGuidePdfUseCase {
  constructor(
    private readonly centerRepo: CenterRepository,
    private readonly pdfGenerator: PdfGeneratorPort,
    private readonly defaultGuideUrl: string,
  ) {}

  async execute(rawInput: GenerateGuidePdfInput = {}): Promise<Buffer> {
    const mode: PdfGuideMode = rawInput.mode ?? 'full';
    const lang: Lang = rawInput.lang ?? 'es';

    if (!VALID_MODES.has(mode)) {
      throw new ValidationError(`Modo de PDF inválido: ${String(mode)}`);
    }
    if (!VALID_LANGS.has(lang)) {
      throw new ValidationError(`Idioma inválido: ${String(lang)}`);
    }

    const districts = rawInput.districts ?? [];
    for (const d of districts) {
      if (!VALID_DISTRICTS.has(d)) {
        throw new ValidationError(`Distrito inválido: ${String(d)}`);
      }
    }

    const services = rawInput.services ?? [];
    for (const s of services) {
      if (!VALID_CATEGORIES.has(s)) {
        throw new ValidationError(`Categoría de servicio inválida: ${String(s)}`);
      }
    }

    const now = rawInput.now ?? new Date();
    const catalog = this.centerRepo.getPublicCatalog();
    const socialServices = catalog.socialServices;

    let selectedCenters: PublicCenter[];

    if (mode === 'full') {
      // Excluir los recursos ya listados en Servicios Sociales para evitar duplicar fichas en guía completa
      selectedCenters = catalog.centers.filter((c) => c.socialServicesBlock === 'none');
    } else if (mode === 'selected') {
      const idSet = new Set((rawInput.ids ?? []).map((id) => id.trim()).filter(Boolean));
      selectedCenters = catalog.centers.filter((c) => idSet.has(c.id));
    } else {
      const districtSet = districts.length > 0 ? new Set(districts) : null;
      const serviceSet = services.length > 0 ? new Set(services) : null;
      const women = Boolean(rawInput.women);
      const pets = Boolean(rawInput.pets);
      const openNow = Boolean(rawInput.openNow);
      const hasServiceCriteria = Boolean(serviceSet || women || pets || openNow);
      const normalizedQuery = normalizeText(rawInput.q ?? '');

      selectedCenters = catalog.centers.filter((center) => {
        if (center.socialServicesBlock !== 'none') {
          return false;
        }
        if (districtSet) {
          const matchesLocationDistrict = center.services.some((s) =>
            (s.locations ?? []).some((loc) => loc.district && districtSet.has(loc.district)),
          );
          if (!districtSet.has(center.district) && !matchesLocationDistrict) {
            return false;
          }
        }
        if (!matchesTextQuery(center, normalizedQuery)) {
          return false;
        }
        if (hasServiceCriteria) {
          return center.services.some((s) => matchesServiceFilters(s, serviceSet, women, pets, openNow, now));
        }
        return true;
      });
    }

    const filterSummary = buildFilterSummary(mode, lang, rawInput);

    return this.pdfGenerator.generateGuidePdf({
      mode,
      lang,
      centers: selectedCenters,
      socialServices,
      filterSummary,
      categories: mode === 'filtered' && services.length > 0 ? services : undefined,
      generatedAt: now,
      guideUrl: this.defaultGuideUrl,
    });
  }
}
