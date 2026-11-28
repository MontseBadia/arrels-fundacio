import type { GeocodedPlace, GeocodingPort } from '@/backend/catalog/domain/ports/GeocodingPort';
import { BARCELONA_BOUNDS } from '@/backend/shared/domain/value-objects/District';

interface NominatimAddress {
  house_number?: string;
  road?: string;
  pedestrian?: string;
  footway?: string;
  square?: string;
  postcode?: string;
  city?: string;
  town?: string;
  village?: string;
  city_district?: string;
  suburb?: string;
  quarter?: string;
  neighbourhood?: string;
  amenity?: string;
  building?: string;
}

interface NominatimResult {
  lat: string;
  lon: string;
  name?: string;
  display_name: string;
  address?: NominatimAddress;
}

const DEFAULT_ENDPOINT = 'https://nominatim.openstreetmap.org';
const REQUEST_TIMEOUT_MS = 6000;
const CACHE_MAX_ENTRIES = 300;

/**
 * Adaptador de OpenStreetMap Nominatim (gratuito, sin API key).
 * Política de uso: máx. 1 req/s e identificarse con User-Agent → cache en memoria
 * y peticiones solo bajo demanda explícita del usuario del backoffice.
 */
export class NominatimGeocoder implements GeocodingPort {
  private static cache = new Map<string, GeocodedPlace | null>();

  constructor(
    private readonly endpoint = process.env.GEOCODER_NOMINATIM_URL || DEFAULT_ENDPOINT,
    private readonly userAgent = process.env.GEOCODER_USER_AGENT ||
      'ArrelsGuiaDeCalle/1.0 (backoffice; https://www.arrelsfundacio.org)'
  ) {}

  async search(query: string): Promise<GeocodedPlace | null> {
    const q = /barcelona/i.test(query) ? query : `${query}, Barcelona`;
    const { minLat, maxLat, minLng, maxLng } = BARCELONA_BOUNDS;
    const params = new URLSearchParams({
      q,
      format: 'jsonv2',
      addressdetails: '1',
      limit: '1',
      countrycodes: 'es',
      'accept-language': 'es',
      viewbox: `${minLng},${maxLat},${maxLng},${minLat}`,
    });
    const results = await this.request<NominatimResult[]>(`/search?${params}`);
    return results && results.length > 0 ? this.toPlace(results[0]) : null;
  }

  async reverse(latitude: number, longitude: number): Promise<GeocodedPlace | null> {
    const params = new URLSearchParams({
      lat: String(latitude),
      lon: String(longitude),
      format: 'jsonv2',
      addressdetails: '1',
      zoom: '18',
      'accept-language': 'es',
    });
    const result = await this.request<NominatimResult & { error?: string }>(`/reverse?${params}`);
    if (!result || result.error) return null;
    const place = this.toPlace(result);
    // Conservamos las coordenadas exactas del enlace, no las del portal más cercano.
    return { ...place, latitude, longitude };
  }

  private async request<T>(path: string): Promise<T | null> {
    const key = path;
    if (NominatimGeocoder.cache.has(key)) {
      return NominatimGeocoder.cache.get(key) as unknown as T | null;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const res = await fetch(`${this.endpoint}${path}`, {
        headers: { 'User-Agent': this.userAgent, Accept: 'application/json' },
        signal: controller.signal,
        cache: 'no-store',
      });
      if (!res.ok) return null;
      const json = (await res.json()) as T;
      if (NominatimGeocoder.cache.size >= CACHE_MAX_ENTRIES) {
        const oldest = NominatimGeocoder.cache.keys().next().value;
        if (oldest !== undefined) NominatimGeocoder.cache.delete(oldest);
      }
      NominatimGeocoder.cache.set(key, json as unknown as GeocodedPlace | null);
      return json;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  private toPlace(r: NominatimResult): GeocodedPlace {
    const a = r.address ?? {};
    return {
      placeName: r.name || a.amenity || a.building || undefined,
      street: a.road || a.pedestrian || a.footway || a.square || undefined,
      houseNumber: a.house_number || undefined,
      postalCode: a.postcode || undefined,
      city: a.city || a.town || a.village || undefined,
      districtHint: a.city_district || a.suburb || a.quarter || a.neighbourhood || undefined,
      displayName: r.display_name,
      latitude: Number(r.lat),
      longitude: Number(r.lon),
    };
  }
}
