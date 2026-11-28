/**
 * Utilidades puras para interpretar enlaces de Google Maps.
 * No hacen red: la expansión de enlaces cortos se resuelve en infraestructura.
 */

const GOOGLE_MAPS_HOST_PATTERNS = [
  /^(www\.)?google\.[a-z.]{2,6}$/i,
  /^maps\.google\.[a-z.]{2,6}$/i,
  /^maps\.app\.goo\.gl$/i,
  /^goo\.gl$/i,
];

export function isGoogleMapsHost(hostname: string): boolean {
  return GOOGLE_MAPS_HOST_PATTERNS.some((re) => re.test(hostname));
}

export function isShortGoogleMapsLink(url: URL): boolean {
  return /^(maps\.app\.)?goo\.gl$/i.test(url.hostname);
}

export function parseGoogleMapsInput(raw: string): URL | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    return isGoogleMapsHost(url.hostname) ? url : null;
  } catch {
    return null;
  }
}

export interface GoogleMapsLinkInfo {
  latitude?: number;
  longitude?: number;
  placeName?: string;
  /** Texto de búsqueda (`q=` / `query=` / `/search/…`) cuando no hay coordenadas. */
  query?: string;
}

function toCoord(lat: string, lng: string): { latitude: number; longitude: number } | null {
  const latitude = Number(lat);
  const longitude = Number(lng);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  return { latitude, longitude };
}

function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment.replace(/\+/g, ' ')).trim();
  } catch {
    return segment.replace(/\+/g, ' ').trim();
  }
}

const COORD_PAIR = /^\s*(-?\d{1,3}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$/;

/** Extrae coordenadas, nombre del lugar o texto de búsqueda de un enlace largo de Google Maps. */
export function extractGoogleMapsLinkInfo(url: URL): GoogleMapsLinkInfo {
  const info: GoogleMapsLinkInfo = {};
  const full = decodeSegment(url.pathname) + url.search;

  // 1) Coordenadas exactas del lugar (!3d<lat>!4d<lng>) — más precisas que el centro del mapa.
  const placeCoords = /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/.exec(url.href);
  // 2) Centro del mapa (@lat,lng,zoom).
  const viewportCoords = /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/.exec(full);
  const coords =
    (placeCoords && toCoord(placeCoords[1], placeCoords[2])) ||
    (viewportCoords && toCoord(viewportCoords[1], viewportCoords[2])) ||
    null;

  const placeMatch = /\/maps\/place\/([^/@]+)/.exec(url.pathname);
  if (placeMatch) {
    const name = decodeSegment(placeMatch[1]);
    const pair = COORD_PAIR.exec(name);
    if (pair) {
      const c = toCoord(pair[1], pair[2]);
      if (c && !coords) Object.assign(info, c);
    } else if (name) {
      info.placeName = name;
    }
  }

  const searchMatch = /\/maps\/search\/([^/@]+)/.exec(url.pathname);
  const q =
    url.searchParams.get('q') ??
    url.searchParams.get('query') ??
    url.searchParams.get('destination') ??
    (searchMatch ? decodeSegment(searchMatch[1]) : null);
  const ll = url.searchParams.get('ll') ?? url.searchParams.get('center');

  if (coords) {
    Object.assign(info, coords);
  } else if (q && COORD_PAIR.test(q)) {
    const [, a, b] = COORD_PAIR.exec(q)!;
    Object.assign(info, toCoord(a, b) ?? {});
  } else if (ll && COORD_PAIR.test(ll)) {
    const [, a, b] = COORD_PAIR.exec(ll)!;
    Object.assign(info, toCoord(a, b) ?? {});
  }

  if (q && !COORD_PAIR.test(q)) {
    info.query = q.trim();
  }

  return info;
}

/** Construye un enlace estable de Google Maps a partir de coordenadas o texto. */
export function buildGoogleMapsSearchUrl(query: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}
