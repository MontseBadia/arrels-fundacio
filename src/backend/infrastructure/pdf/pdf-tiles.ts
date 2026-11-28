import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';

/**
 * Mapa base real para el PDF: teselas XYZ (Web Mercator) del mapa estándar del ICGC en color
 * (datos abiertos CC BY 4.0, sin clave). Se descargan en el servidor y se guardan en disco para
 * siempre (`data/map-tiles/estandard/{z}/{x}/{y}.png`); si no hay red ni caché, el mapa cae al
 * dibujo vectorial.
 */

/** Estilo del mapa base: `estandard` (color: parques verdes, mar azul). */
export type TileStyle = 'estandard';
export const TILE_STYLE: TileStyle = 'estandard';

export const TILE_URL_TEMPLATE = `https://geoserveis.icgc.cat/servei/catalunya/mapa-base/wmts/${TILE_STYLE}/MON3857NW/{z}/{x}/{y}.png`;
export const TILE_SIZE_PX = 256;
const USER_AGENT = 'ArrelsStreetGuide/1.0 (+https://www.arrelsfundacio.org)';
const FETCH_TIMEOUT_MS = 5000;
const CONCURRENCY = 6;
/** Tras un fallo de red no se reintenta durante este tiempo (evita esperas en cada PDF sin internet). */
const NETWORK_BACKOFF_MS = 5 * 60 * 1000;
/**
 * Tamaño objetivo de una tesela en el papel (pt), según el uso del mapa:
 * - overview: 256 px → ~192 pt; nombres de barrio grandes, legibles en el mapa general.
 * - streets: 256 px → ~110 pt; un nivel más de zoom, con nombres de calle (mapa ampliado).
 */
export const TARGET_TILE_PT = { overview: 192, streets: 110 } as const;
export type BasemapDetail = keyof typeof TARGET_TILE_PT;
const MIN_ZOOM = 10;
const MAX_ZOOM = 17;
const MAX_TILES = 64;

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export interface GeoBoundsLike {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

// ---------- Web Mercator (coordenadas de mundo en [0, 1]) ----------

export function mercX(lng: number): number {
  return (lng + 180) / 360;
}

export function mercY(lat: number): number {
  const rad = (lat * Math.PI) / 180;
  return (1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2;
}

/** Proyección de una caja geográfica dentro de un rectángulo del papel (escala = pt por unidad de mundo). */
export interface MercatorFrame {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Centro de la caja en coordenadas de mundo. */
  cx: number;
  cy: number;
  scale: number;
}

export function makeMercatorFrame(
  b: GeoBoundsLike,
  x: number,
  y: number,
  w: number,
  h: number,
): MercatorFrame {
  const x0 = mercX(b.minLng);
  const x1 = mercX(b.maxLng);
  const y0 = mercY(b.maxLat);
  const y1 = mercY(b.minLat);
  const scale = Math.min(w / (x1 - x0), h / (y1 - y0));
  return { x, y, w, h, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, scale };
}

export function projectMercator(f: MercatorFrame, lat: number, lng: number): [number, number] {
  return [f.x + f.w / 2 + (mercX(lng) - f.cx) * f.scale, f.y + f.h / 2 + (mercY(lat) - f.cy) * f.scale];
}

/** Metros reales por punto del papel a una latitud dada. */
export function metersPerPoint(f: MercatorFrame, lat: number): number {
  return (40_075_016.686 * Math.cos((lat * Math.PI) / 180)) / f.scale;
}

// ---------- Teselas ----------

export interface TileRef {
  z: number;
  x: number;
  y: number;
}

export interface PlacedTile extends TileRef {
  /** Posición y tamaño en el papel (pt). */
  px: number;
  py: number;
  size: number;
}

export interface Basemap {
  zoom: number;
  tiles: Array<PlacedTile & { data: Buffer }>;
}

export function chooseZoom(f: MercatorFrame, detail: BasemapDetail = 'overview'): number {
  const z = Math.round(Math.log2(f.scale / TARGET_TILE_PT[detail]));
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z));
}

/** Teselas que cubren el rectángulo completo del mapa, con su posición exacta en el papel. */
export function tilesForFrame(f: MercatorFrame, zoom = chooseZoom(f)): PlacedTile[] {
  const n = 2 ** zoom;
  const wx0 = f.cx - f.w / 2 / f.scale;
  const wx1 = f.cx + f.w / 2 / f.scale;
  const wy0 = f.cy - f.h / 2 / f.scale;
  const wy1 = f.cy + f.h / 2 / f.scale;
  const tx0 = Math.max(0, Math.floor(wx0 * n));
  const tx1 = Math.min(n - 1, Math.floor(wx1 * n));
  const ty0 = Math.max(0, Math.floor(wy0 * n));
  const ty1 = Math.min(n - 1, Math.floor(wy1 * n));
  const size = f.scale / n;
  const tiles: PlacedTile[] = [];
  for (let ty = ty0; ty <= ty1; ty++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      tiles.push({
        z: zoom,
        x: tx,
        y: ty,
        px: f.x + f.w / 2 + (tx / n - f.cx) * f.scale,
        py: f.y + f.h / 2 + (ty / n - f.cy) * f.scale,
        size,
      });
    }
  }
  return tiles;
}

export function tileCacheDir(): string {
  return process.env.PDF_TILE_CACHE_DIR || path.join(process.cwd(), 'data', 'map-tiles');
}

function tilePath(t: TileRef): string {
  return path.join(tileCacheDir(), TILE_STYLE, String(t.z), String(t.x), `${t.y}.png`);
}

function tileUrl(t: TileRef): string {
  return TILE_URL_TEMPLATE
    .replace('{z}', String(t.z))
    .replace('{x}', String(t.x))
    .replace('{y}', String(t.y));
}

function isPng(buf: Buffer): boolean {
  return buf.length > PNG_SIGNATURE.length && buf.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE);
}

let networkDownUntil = 0;

/** Olvida el estado "sin red" (tests y script de precarga). */
export function resetTileNetworkState(): void {
  networkDownUntil = 0;
}

async function readPng(file: string): Promise<Buffer | null> {
  try {
    const buf = await readFile(file);
    return isPng(buf) ? buf : null;
  } catch {
    return null;
  }
}

function readCached(t: TileRef): Promise<Buffer | null> {
  return readPng(tilePath(t));
}

class TileHttpError extends Error {}

async function fetchTileOnce(t: TileRef): Promise<Buffer> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(tileUrl(t), {
      headers: { 'User-Agent': USER_AGENT, Accept: 'image/png' },
      signal: controller.signal,
    });
    if (!res.ok) throw new TileHttpError(`HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (!isPng(buf)) throw new TileHttpError('not a PNG');
    return buf;
  } finally {
    clearTimeout(timer);
  }
}

async function downloadTile(t: TileRef): Promise<Buffer | null> {
  if (process.env.PDF_TILES_OFFLINE === '1' || Date.now() < networkDownUntil) return null;
  let buf: Buffer | null = null;
  for (let attempt = 0; attempt < 2 && !buf; attempt++) {
    try {
      buf = await fetchTileOnce(t);
    } catch (error) {
      if (error instanceof TileHttpError) return null; // respuesta del servidor: no es falta de red
      if (attempt === 1) {
        // Sin red (o servidor caído): no se reintenta en un rato para no frenar cada PDF.
        networkDownUntil = Date.now() + NETWORK_BACKOFF_MS;
        return null;
      }
    }
  }
  if (!buf) return null;
  try {
    const file = tilePath(t);
    await mkdir(path.dirname(file), { recursive: true });
    const tmp = `${file}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
    await writeFile(tmp, buf);
    await rename(tmp, file);
  } catch {
    // Sin disco escribible: se usa igualmente la tesela en memoria.
  }
  return buf;
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  });
  await Promise.all(workers);
  return out;
}

/** Carga (de caché o de la red) las teselas indicadas. Devuelve null si falta alguna. */
export async function loadTiles<T extends TileRef>(tiles: T[]): Promise<Array<T & { data: Buffer }> | null> {
  if (tiles.length === 0 || tiles.length > MAX_TILES) return null;
  const loaded = await mapLimit(
    tiles,
    CONCURRENCY,
    async (t) => (await readCached(t)) ?? (await downloadTile(t)),
  );
  if (loaded.some((b) => b === null)) return null;
  return tiles.map((t, i) => ({ ...t, data: loaded[i]! }));
}

/** Mapa base para una caja del PDF, o null si no hay teselas (se dibuja el mapa vectorial). */
export async function loadBasemap(
  bounds: GeoBoundsLike,
  x: number,
  y: number,
  w: number,
  h: number,
  detail: BasemapDetail = 'overview',
): Promise<Basemap | null> {
  const frame = makeMercatorFrame(bounds, x, y, w, h);
  const zoom = chooseZoom(frame, detail);
  const tiles = await loadTiles(tilesForFrame(frame, zoom));
  return tiles ? { zoom, tiles } : null;
}
