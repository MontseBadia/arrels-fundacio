import { ValidationError } from '@/backend/shared/domain/errors/DomainError';
import type {
  PlaceContacts,
  PlaceContactSource,
  WebsiteContactScraperPort,
} from '../../domain/ports/PlaceContactPort';
import { normalizeWebsite } from '../../domain/services/ContactExtraction';

export interface FindCenterContactsInput {
  name?: string;
  latitude: number;
  longitude: number;
  /** Web ya conocida (p. ej. escrita en el formulario) para leer email/teléfono. */
  website?: string;
}

export type ContactOrigin = PlaceContactSource['id'] | 'website';

export interface FoundCenterContacts extends PlaceContacts {
  sources: Partial<Record<keyof PlaceContacts, ContactOrigin>>;
}

/**
 * Best effort para descubrir teléfono, email y web públicos de un recurso:
 * 1) fuentes de lugares en paralelo (Google Places si hay clave, OpenStreetMap),
 * 2) si hay web y falta email/teléfono, se lee la propia web.
 */
export class FindCenterContactsUseCase {
  constructor(
    private readonly sources: PlaceContactSource[],
    private readonly scraper: WebsiteContactScraperPort
  ) {}

  async execute(input: FindCenterContactsInput): Promise<FoundCenterContacts> {
    const { latitude, longitude } = input;
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      throw new ValidationError('Coordenadas inválidas');
    }

    const result: FoundCenterContacts = { sources: {} };
    const knownWebsite = input.website ? normalizeWebsite(input.website) : undefined;

    const found = await Promise.all(
      this.sources.map(async (s) => ({
        id: s.id,
        contacts: await s.find({ name: input.name, latitude, longitude }).catch(() => null),
      }))
    );
    // El orden de `sources` define la prioridad.
    for (const { id, contacts } of found) {
      if (!contacts) continue;
      for (const key of ['phone', 'email', 'website'] as const) {
        if (!result[key] && contacts[key]) {
          result[key] = contacts[key];
          result.sources[key] = id;
        }
      }
    }

    const website = knownWebsite ?? result.website;
    if (website && (!result.email || !result.phone)) {
      const scraped = await this.scraper.scrape(website).catch(() => null);
      if (scraped?.email && !result.email) {
        result.email = scraped.email;
        result.sources.email = 'website';
      }
      if (scraped?.phone && !result.phone) {
        result.phone = scraped.phone;
        result.sources.phone = 'website';
      }
    }

    return result;
  }
}
