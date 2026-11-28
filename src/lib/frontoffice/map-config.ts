/**
 * Configuración compartida del mapa real (teselas raster) entre Leaflet y el Service Worker.
 * Mapa base del Institut Cartogràfic i Geològic de Catalunya (ICGC), estilo "estándar" (parques, agua y metro con color suave):
 * callejero sobrio y legible, datos abiertos (CC BY 4.0), sin clave de API y servido con CORS,
 * así que el SW puede guardar las teselas para usarlas sin conexión.
 */
export const TILE_HOST = 'geoserveis.icgc.cat';
export const TILE_SUBDOMAINS: readonly string[] = [];
export const TILE_URL_TEMPLATE =
  'https://geoserveis.icgc.cat/servei/catalunya/mapa-base/wmts/estandard/MON3857NW/{z}/{x}/{y}.png';
export const TILE_ATTRIBUTION =
  'Mapa base &copy; <a href="https://www.icgc.cat/">ICGC</a> &middot; &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
/** Peso medio medido de una tesela estándar en Barcelona, z11–14 (KB). */
export const AVG_TILE_KB = 70;
export const TILE_CACHE_NAME = 'arrels-map-tiles-v3';

/** Caja de Barcelona ciudad (cubre todos los recursos publicados). */
export const BARCELONA_BOUNDS = {
  south: 41.32,
  west: 2.07,
  north: 41.47,
  east: 2.26,
} as const;
export const BARCELONA_CENTER: [number, number] = [41.3874, 2.1686];
export const MAP_MIN_ZOOM = 11;
export const MAP_MAX_ZOOM = 18;
/**
 * Niveles que se guardan por defecto para uso sin conexión (≈ 130 teselas, ~9 MB).
 * Por encima de OFFLINE_MAX_NATIVE_ZOOM, sin conexión se amplían las teselas de z14
 * (calles legibles) y se superponen las de detalle que el usuario ya haya visto.
 */
export const OFFLINE_ZOOM_LEVELS = [11, 12, 13, 14] as const;
export const OFFLINE_MAX_NATIVE_ZOOM = 14;
