import type {
  PlaceContactQuery,
  PlaceContacts,
  PlaceContactSource,
} from '@/backend/catalog/domain/ports/PlaceContactPort';
import {
  nameSimilarity,
  normalizePhone,
  normalizeWebsite,
} from '@/backend/catalog/domain/services/ContactExtraction';

interface PlacesResponse {
  places?: Array<{
    displayName?: { text?: string };
    nationalPhoneNumber?: string;
    internationalPhoneNumber?: string;
    websiteUri?: string;
  }>;
}

/**
 * Google Places API (New) · Text Search. Opcional: solo se activa si existe
 * GOOGLE_PLACES_API_KEY. Google no expone emails; aporta teléfono y web.
 */
export class GooglePlacesContactSource implements PlaceContactSource {
  readonly id = 'google_places' as const;

  constructor(private readonly apiKey: string) {}

  static fromEnv(): GooglePlacesContactSource | null {
    const key = process.env.GOOGLE_PLACES_API_KEY?.trim();
    return key ? new GooglePlacesContactSource(key) : null;
  }

  async find(query: PlaceContactQuery): Promise<PlaceContacts | null> {
    if (!query.name?.trim()) return null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
        method: 'POST',
        signal: controller.signal,
        cache: 'no-store',
        headers: {
          'content-type': 'application/json',
          'X-Goog-Api-Key': this.apiKey,
          'X-Goog-FieldMask':
            'places.displayName,places.nationalPhoneNumber,places.internationalPhoneNumber,places.websiteUri',
        },
        body: JSON.stringify({
          textQuery: query.name,
          languageCode: 'es',
          maxResultCount: 3,
          locationBias: {
            circle: {
              center: { latitude: query.latitude, longitude: query.longitude },
              radius: 200,
            },
          },
        }),
      });
      if (!res.ok) return null;
      const json = (await res.json()) as PlacesResponse;
      const place = (json.places ?? []).find(
        (p) => nameSimilarity(query.name ?? '', p.displayName?.text ?? '') >= 0.5
      );
      if (!place) return null;
      const phone = place.nationalPhoneNumber ?? place.internationalPhoneNumber;
      return {
        phone: phone ? normalizePhone(phone) ?? phone : undefined,
        website: place.websiteUri ? normalizeWebsite(place.websiteUri) : undefined,
      };
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
}
