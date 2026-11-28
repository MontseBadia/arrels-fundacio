/**
 * Ayudas de cliente para el modo sin conexión (Service Worker en /public/sw.js).
 * Todas las funciones son seguras durante SSR: sin `window` no hacen nada.
 *
 * El paquete de teselas de Barcelona NO se descarga automáticamente (los usuarios pueden
 * tener datos limitados): la UI ofrece un botón explícito. Las teselas que se ven navegando
 * se guardan pasivamente en el SW.
 */
import {
  BARCELONA_BOUNDS,
  OFFLINE_ZOOM_LEVELS,
  AVG_TILE_KB,
  TILE_CACHE_NAME,
  TILE_URL_TEMPLATE,
} from './map-config';

// Ligado al nombre de la caché de teselas: si cambia el estilo del mapa, se vuelve a guardar.
const OFFLINE_MAP_STATUS_KEY = `arrels-offline-map:${TILE_CACHE_NAME}`;
const PERSIST_ASKED_KEY = 'arrels-persist-asked-v1';
const SW_READY_TIMEOUT_MS = 8000;

type OfflineMapStatus = 'none' | 'partial' | 'complete';

const isBrowser = () => typeof window !== 'undefined' && typeof navigator !== 'undefined';
const hasSW = () => isBrowser() && 'serviceWorker' in navigator;

function safeGetItem(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetItem(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* almacenamiento bloqueado o lleno */
  }
}

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!hasSW()) return null;
  try {
    return await navigator.serviceWorker.register('/sw.js');
  } catch {
    return null;
  }
}

/** Devuelve el SW activo (esperando a que esté listo, con timeout). */
async function getActiveWorker(): Promise<ServiceWorker | null> {
  if (!hasSW()) return null;
  const ready = navigator.serviceWorker.ready.then((reg) => reg.active ?? null);
  const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), SW_READY_TIMEOUT_MS));
  return (await Promise.race([ready, timeout])) ?? navigator.serviceWorker.controller ?? null;
}

const CACHEABLE_EXT = /\.(js|mjs|css|woff2?|ttf|otf|png|jpe?g|svg|webp|gif|ico|webmanifest)$/i;

/** Recoge las URLs same-origin de scripts/estilos/fuentes/imágenes que la página ha cargado. */
function collectLoadedAssetUrls(): string[] {
  const origin = window.location.origin;
  const urls = new Set<string>();
  const add = (raw: string | null | undefined) => {
    if (!raw) return;
    try {
      const url = new URL(raw, origin);
      if (url.origin !== origin) return;
      if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/backoffice')) return;
      url.hash = '';
      urls.add(url.href);
    } catch {
      /* URL inválida */
    }
  };

  try {
    const entries = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
    for (const entry of entries) {
      let pathname = '';
      try {
        pathname = new URL(entry.name).pathname;
      } catch {
        continue;
      }
      if (pathname.startsWith('/_next/static/') || CACHEABLE_EXT.test(pathname)) {
        add(entry.name);
      }
    }
  } catch {
    /* Performance API no disponible */
  }

  document.querySelectorAll<HTMLScriptElement>('script[src]').forEach((el) => add(el.src));
  document
    .querySelectorAll<HTMLLinkElement>(
      'link[rel="stylesheet"][href], link[rel="preload"][href], link[rel="modulepreload"][href], link[rel="icon"][href], link[rel="manifest"][href], link[rel="apple-touch-icon"][href]'
    )
    .forEach((el) => add(el.href));

  return [...urls];
}

/**
 * Envía al SW cada recurso same-origin (script/estilo/fuente/imagen) que la página cargó para
 * que una recarga sin conexión funcione. Llamar tras `load`.
 */
export async function cacheLoadedAssets(): Promise<void> {
  if (!hasSW()) return;
  const worker = await getActiveWorker();
  if (!worker) return;
  const urls = collectLoadedAssetUrls();
  if (urls.length === 0) return;

  await new Promise<void>((resolve) => {
    const channel = new MessageChannel();
    const timer = setTimeout(resolve, 30_000);
    channel.port1.onmessage = (event) => {
      if (event.data?.type === 'CACHE_URLS_DONE') {
        clearTimeout(timer);
        resolve();
      }
    };
    worker.postMessage({ type: 'CACHE_URLS', urls }, [channel.port2]);
  });
}

// ---------- Teselas ----------

function lonToTileX(lon: number, z: number): number {
  return Math.floor(((lon + 180) / 360) * 2 ** z);
}

function latToTileY(lat: number, z: number): number {
  const rad = (lat * Math.PI) / 180;
  return Math.floor(((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * 2 ** z);
}

/**
 * Enumera las URLs de teselas de BARCELONA_BOUNDS × OFFLINE_ZOOM_LEVELS.
 * Pura y determinista (rota subdominios por (x + y) como hace Leaflet).
 */
export function enumerateOfflineTileUrls(): string[] {
  const { south, west, north, east } = BARCELONA_BOUNDS;
  const urls: string[] = [];
  for (const z of OFFLINE_ZOOM_LEVELS) {
    const xMin = lonToTileX(west, z);
    const xMax = lonToTileX(east, z);
    const yMin = latToTileY(north, z);
    const yMax = latToTileY(south, z);
    for (let x = xMin; x <= xMax; x++) {
      for (let y = yMin; y <= yMax; y++) {
        urls.push(
          TILE_URL_TEMPLATE.replace('{z}', String(z))
            .replace('{x}', String(x))
            .replace('{y}', String(y))
        );
      }
    }
  }
  return urls;
}

/** Tamaño aproximado del paquete de mapa (MB, 1 decimal), AVG_TILE_KB por tesela. */
export function estimateOfflineMapSizeMB(): number {
  const mb = (enumerateOfflineTileUrls().length * AVG_TILE_KB) / 1024;
  return Math.round(mb);
}

export function getOfflineMapStatus(): { status: OfflineMapStatus; at: string | null } {
  if (!isBrowser()) return { status: 'none', at: null };
  const raw = safeGetItem(OFFLINE_MAP_STATUS_KEY);
  if (!raw) return { status: 'none', at: null };
  try {
    const parsed = JSON.parse(raw) as { status?: string; at?: string };
    if (parsed.status === 'complete' || parsed.status === 'partial') {
      return { status: parsed.status, at: typeof parsed.at === 'string' ? parsed.at : null };
    }
  } catch {
    /* JSON inválido */
  }
  return { status: 'none', at: null };
}

/**
 * Pide al SW descargar todas las teselas de Barcelona; resuelve al terminar.
 * Guarda el estado en localStorage (clave ligada a TILE_CACHE_NAME).
 */
export async function downloadOfflineMap(
  onProgress?: (done: number, total: number) => void
): Promise<{ done: number; total: number; failed: number }> {
  const urls = enumerateOfflineTileUrls();
  const total = urls.length;
  if (!hasSW()) return { done: 0, total, failed: total };

  const worker = await getActiveWorker();
  if (!worker) return { done: 0, total, failed: total };

  const result = await new Promise<{ done: number; total: number; failed: number }>((resolve) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = (event) => {
      const data = event.data;
      if (data?.type === 'TILES_PROGRESS') {
        onProgress?.(data.done, data.total);
      } else if (data?.type === 'TILES_DONE') {
        channel.port1.close();
        resolve({ done: data.done ?? 0, total: data.total ?? total, failed: data.failed ?? 0 });
      }
    };
    worker.postMessage({ type: 'DOWNLOAD_TILES', urls }, [channel.port2]);
  });

  const saved = result.done - result.failed;
  if (saved > 0) {
    safeSetItem(
      OFFLINE_MAP_STATUS_KEY,
      JSON.stringify({
        status: result.failed === 0 ? 'complete' : 'partial',
        at: new Date().toISOString(),
      })
    );
  }
  if (saved > 0) void requestPersistentStorage();
  return result;
}

/** Pide navigator.storage.persist() una sola vez para que el navegador no borre la guía. */
export async function requestPersistentStorage(): Promise<boolean> {
  if (!isBrowser() || !navigator.storage?.persist) return false;
  try {
    if (navigator.storage.persisted && (await navigator.storage.persisted())) return true;
    if (safeGetItem(PERSIST_ASKED_KEY)) return false;
    safeSetItem(PERSIST_ASKED_KEY, new Date().toISOString());
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}
