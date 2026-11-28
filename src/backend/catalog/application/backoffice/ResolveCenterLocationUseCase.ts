import { ValidationError } from '@/backend/shared/domain/errors/DomainError';
import {
  BARCELONA_DISTRICTS,
  resolveDistrict,
  type BarcelonaDistrictId,
} from '@/backend/shared/domain/value-objects/District';
import type { GeocodedPlace, GeocodingPort } from '../../domain/ports/GeocodingPort';
import {
  buildGoogleMapsSearchUrl,
  extractGoogleMapsLinkInfo,
  parseGoogleMapsInput,
} from '../../domain/services/GoogleMapsUrl';

/** Expande enlaces cortos (maps.app.goo.gl) a su URL larga. Inyectable para tests. */
export type ShortLinkExpander = (url: URL) => Promise<URL | null>;

export type ResolveCenterLocationInput =
  | { source: 'google_maps'; googleMapsUrl: string }
  | { source: 'address'; address: string };

export interface ResolvedCenterLocation {
  /** Nombre del lugar sugerido (solo desde Google Maps). */
  name?: string;
  /** Dirección normalizada «Calle, número». */
  address?: string;
  postalCode?: string;
  city?: string;
  district: BarcelonaDistrictId;
  districtName: string;
  latitude: number;
  longitude: number;
  googleMapsUrl: string;
  displayName: string;
}

function formatStreetAddress(place: GeocodedPlace): string | undefined {
  if (!place.street) return undefined;
  return place.houseNumber ? `${place.street}, ${place.houseNumber}` : place.street;
}

export class ResolveCenterLocationUseCase {
  constructor(
    private readonly geocoder: GeocodingPort,
    private readonly expandShortLink: ShortLinkExpander
  ) {}

  async execute(input: ResolveCenterLocationInput): Promise<ResolvedCenterLocation | null> {
    if (input.source === 'address') {
      const address = input.address?.trim();
      if (!address || address.length < 4) {
        throw new ValidationError('Indica una dirección para localizarla');
      }
      const place = await this.geocoder.search(address);
      if (!place) return null;
      return this.toResult(place, {
        googleMapsUrl: buildGoogleMapsSearchUrl(
          [formatStreetAddress(place) ?? address, place.postalCode, place.city ?? 'Barcelona']
            .filter(Boolean)
            .join(', ')
        ),
      });
    }

    let url = parseGoogleMapsInput(input.googleMapsUrl ?? '');
    if (!url) {
      throw new ValidationError('El enlace no parece de Google Maps');
    }
    const originalUrl = url.href;

    let info = extractGoogleMapsLinkInfo(url);
    if (info.latitude === undefined && !info.query && !info.placeName) {
      const expanded = await this.expandShortLink(url);
      if (expanded) {
        url = expanded;
        info = extractGoogleMapsLinkInfo(url);
      }
    }

    let place: GeocodedPlace | null = null;
    if (info.latitude !== undefined && info.longitude !== undefined) {
      place = await this.geocoder.reverse(info.latitude, info.longitude);
      if (!place) {
        place = {
          displayName: info.placeName ?? `${info.latitude}, ${info.longitude}`,
          latitude: info.latitude,
          longitude: info.longitude,
        };
      }
    } else {
      const text = info.query ?? info.placeName;
      if (text) place = await this.geocoder.search(text);
    }
    if (!place) return null;

    return this.toResult(place, {
      name: info.placeName ?? place.placeName,
      googleMapsUrl: originalUrl,
    });
  }

  private toResult(
    place: GeocodedPlace,
    extra: { name?: string; googleMapsUrl: string }
  ): ResolvedCenterLocation {
    const district = resolveDistrict(
      place.latitude,
      place.longitude,
      place.postalCode,
      place.districtHint
    );
    return {
      name: extra.name,
      address: formatStreetAddress(place),
      postalCode: place.postalCode,
      city: place.city,
      district,
      districtName: BARCELONA_DISTRICTS.find((d) => d.id === district)?.name ?? district,
      latitude: place.latitude,
      longitude: place.longitude,
      googleMapsUrl: extra.googleMapsUrl,
      displayName: place.displayName,
    };
  }
}
