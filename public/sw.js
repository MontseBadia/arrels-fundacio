/* Service Worker · Guía de Calle Arrels
 * Objetivo: que la guía (página, catálogo, pictogramas y mapa) funcione sin conexión
 * en móviles básicos sin datos.
 *
 * Fichero estático: no puede importar TS. Las constantes del mapa están duplicadas de
 * src/lib/frontoffice/map-config.ts (TILE_HOST, TILE_CACHE_NAME). Mantenerlas sincronizadas.
 */

const APP_CACHE = 'arrels-guide-v6';
// = TILE_CACHE_NAME en map-config.ts. NO cambiar sin cambiarlo allí: se conserva entre versiones.
const TILE_CACHE = 'arrels-map-tiles-v3';
// = TILE_HOST en map-config.ts
const TILE_HOST = 'geoserveis.icgc.cat';
const TILE_CACHE_MAX_ENTRIES = 3000;
const TILE_TRIM_EVERY = 50; // comprobar el límite cada N inserciones
const NAVIGATION_TIMEOUT_MS = 3500;
const CATALOG_TIMEOUT_MS = 4000;
const TILE_DOWNLOAD_CONCURRENCY = 6;

const GUIDE_ICONS = [
  'descansar',
  'comer',
  'duchas',
  'consigna',
  'trabajo',
  'drets',
  'mujeres',
  'mascotas',
  'agresion',
  'drogas',
  'sanitaria',
].flatMap((name) => [`/icons/guide/${name}.png`, `/icons/guide/color/${name}.png`]);

const PRECACHE = [
  '/',
  '/embed',
  '/manifest.webmanifest',
  '/icons/icon-192.svg',
  '/icons/icon-512.svg',
  '/brand/arrels-logo.png',
  '/brand/arrels-symbol.png',
  ...GUIDE_ICONS,
];

// Tesela neutra 1x1 gris claro (#EEECE9) para cuando no hay red ni caché.
const BLANK_TILE_B64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGN49+YlAAWPAsR7a353AAAAAElFTkSuQmCC';

/**
 * Sin red ni caché: respondemos con error para que cada capa de Leaflet use su propio
 * `errorTileUrl` (gris en la base, transparente en la de detalle, que deja ver la base ampliada).
 */
function blankTileResponse() {
  return new Response('', { status: 504, statusText: 'offline' });
}

// eslint-disable-next-line no-unused-vars
function legacyBlankTile() {
  const bin = atob(BLANK_TILE_B64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Response(bytes, {
    status: 200,
    headers: { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' },
  });
}

function fetchWithTimeout(request, ms) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      if (controller) controller.abort();
      reject(new Error('timeout'));
    }, ms);
    fetch(request, controller ? { signal: controller.signal } : undefined).then(
      (res) => {
        clearTimeout(timer);
        resolve(res);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function putInAppCache(key, response) {
  try {
    const cache = await caches.open(APP_CACHE);
    await cache.put(key, response);
  } catch (_) {
    /* cuota llena u otro error: ignorar */
  }
}

// ---------- Install / activate ----------

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(APP_CACHE).then((cache) =>
      Promise.allSettled(
        PRECACHE.map((url) =>
          fetch(url, { cache: 'reload' })
            .then((res) => (res && res.ok ? cache.put(url, res) : undefined))
            .catch(() => undefined)
        )
      )
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key !== APP_CACHE && key !== TILE_CACHE)
          .map((oldKey) => caches.delete(oldKey))
      );
      await self.clients.claim();
    })()
  );
});

// ---------- Teselas ----------

function isTileUrl(url) {
  return url.hostname === TILE_HOST || url.hostname.endsWith('.' + TILE_HOST);
}

/** Clave de caché normalizada (host fijo, sin query) para no duplicar teselas. */
function tileCacheKey(url) {
  const u = new URL(url);
  return `https://${TILE_HOST}${u.pathname}`;
}

let tileInsertsSinceTrim = 0;

async function trimTileCache(force) {
  tileInsertsSinceTrim++;
  if (!force && tileInsertsSinceTrim < TILE_TRIM_EVERY) return;
  tileInsertsSinceTrim = 0;
  try {
    const cache = await caches.open(TILE_CACHE);
    const keys = await cache.keys();
    const excess = keys.length - TILE_CACHE_MAX_ENTRIES;
    if (excess <= 0) return;
    // cache.keys() devuelve en orden de inserción: las primeras son las más antiguas.
    await Promise.all(keys.slice(0, excess).map((req) => cache.delete(req)));
  } catch (_) {
    /* ignorar */
  }
}

async function storeTile(key, response) {
  try {
    const cache = await caches.open(TILE_CACHE);
    await cache.put(key, response);
    await trimTileCache(false);
  } catch (_) {
    /* cuota llena: ignorar */
  }
}

async function handleTile(request) {
  const key = tileCacheKey(request.url);
  const cache = await caches.open(TILE_CACHE);
  const cached = await cache.match(key);
  if (cached) return cached;
  try {
    const response = await fetch(request);
    // Solo guardamos respuestas CORS correctas (no opacas: no se puede saber si son válidas).
    if (response && response.ok && response.type !== 'opaque') {
      await storeTile(key, response.clone());
    }
    return response;
  } catch (_) {
    return blankTileResponse();
  }
}

// ---------- Fetch ----------

/** En producción Next pone un hash de contenido en el nombre: esos ficheros nunca cambian. */
function isImmutableAsset(path) {
  return (
    path.startsWith('/_next/static/') &&
    (/[-.][0-9a-f]{8,}\.(js|css|woff2?|png|svg|jpg)$/i.test(path) || path.startsWith('/_next/static/media/'))
  );
}

/** Los chunks de dev llevan `?v=<timestamp>`: se guardan sin query para encontrarlos sin red. */
function stripQuery(url) {
  return url.origin + url.pathname;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  if (isTileUrl(url)) {
    event.respondWith(handleTile(request));
    return;
  }

  if (url.origin !== self.location.origin) return;

  const path = url.pathname;

  // Nunca cachear: PDF (requiere servidor), backoffice y actualización.
  if (
    path.startsWith('/api/public/pdf') ||
    path.startsWith('/api/backoffice') ||
    path.startsWith('/backoffice') ||
    path.startsWith('/actualizar')
  ) {
    return;
  }

  // Catálogo público: network-first con timeout, fallback a caché.
  if (path === '/api/public/catalog') {
    event.respondWith(
      fetchWithTimeout(request, CATALOG_TIMEOUT_MS)
        .then((response) => {
          if (response && response.ok) {
            event.waitUntil(putInAppCache(path, response.clone()));
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(path);
          if (cached) return cached;
          return new Response(JSON.stringify({ error: 'offline' }), {
            status: 503,
            headers: { 'Content-Type': 'application/json' },
          });
        })
    );
    return;
  }

  // Navegación: network-first con timeout; fallback a página por ruta (sin query) y luego '/'.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetchWithTimeout(request, NAVIGATION_TIMEOUT_MS)
        .then((response) => {
          if (response && response.ok) {
            event.waitUntil(putInAppCache(path, response.clone()));
          }
          return response;
        })
        .catch(async () => {
          const cachedByPath = await caches.match(path, { ignoreSearch: true });
          if (cachedByPath) return cachedByPath;
          const cachedRoot = await caches.match('/');
          return cachedRoot || Response.error();
        })
    );
    return;
  }

  // Chunks sin hash de contenido (p. ej. `next dev`): network-first con caché de respaldo,
  // así nunca se sirve código viejo y aun así funcionan sin conexión.
  if (path.startsWith('/_next/') && !isImmutableAsset(path)) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) event.waitUntil(putInAppCache(stripQuery(url), response.clone()));
          return response;
        })
        .catch(async () => (await caches.match(stripQuery(url))) || Response.error())
    );
    return;
  }

  // Assets inmutables (con hash) e iconos: cache-first con revalidación en segundo plano.
  if (
    path.startsWith('/_next/static/') ||
    path.startsWith('/icons/') ||
    path.startsWith('/brand/') ||
    path === '/manifest.webmanifest'
  ) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const networkFetch = fetch(request)
          .then((response) => {
            if (response && response.ok) {
              const copy = response.clone();
              event.waitUntil(putInAppCache(request, copy));
            }
            return response;
          })
          .catch(() => cached || Response.error());

        if (cached) {
          event.waitUntil(networkFetch.then(() => undefined, () => undefined));
          return cached;
        }
        return networkFetch;
      })
    );
  }
});

// ---------- Mensajes ----------

function reply(event, message) {
  if (event.ports && event.ports[0]) {
    event.ports[0].postMessage(message);
  } else if (event.source && typeof event.source.postMessage === 'function') {
    event.source.postMessage(message);
  }
}

async function cacheUrls(urls) {
  const cache = await caches.open(APP_CACHE);
  let cached = 0;
  await Promise.allSettled(
    urls.map(async (raw) => {
      let url;
      try {
        url = new URL(raw, self.location.origin);
      } catch (_) {
        return;
      }
      if (url.origin !== self.location.origin) return;
      const key = url.pathname.startsWith('/_next/') && !isImmutableAsset(url.pathname) ? stripQuery(url) : url.href;
      const existing = await cache.match(key);
      if (existing) {
        cached++;
        return;
      }
      const res = await fetch(url.href, { credentials: 'same-origin' });
      if (res && res.ok) {
        await cache.put(key, res);
        cached++;
      }
    })
  );
  return cached;
}

async function downloadTiles(urls, onProgress) {
  const cache = await caches.open(TILE_CACHE);
  const total = urls.length;
  let done = 0;
  let failed = 0;
  let index = 0;
  let lastPost = 0;

  async function worker() {
    while (index < urls.length) {
      const url = urls[index++];
      try {
        const key = tileCacheKey(url);
        const existing = await cache.match(key);
        if (!existing) {
          const res = await fetch(url, { mode: 'cors', credentials: 'omit' });
          if (res && res.ok) {
            await cache.put(key, res);
          } else {
            failed++;
          }
        }
      } catch (_) {
        failed++;
      }
      done++;
      const now = Date.now();
      if (now - lastPost > 150 || done === total) {
        lastPost = now;
        onProgress(done, total);
      }
    }
  }

  const workers = [];
  for (let i = 0; i < Math.min(TILE_DOWNLOAD_CONCURRENCY, total); i++) workers.push(worker());
  await Promise.all(workers);
  await trimTileCache(true);
  return { done, total, failed };
}

self.addEventListener('message', (event) => {
  const data = event.data || {};

  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }

  if (data.type === 'CACHE_URLS' && Array.isArray(data.urls)) {
    event.waitUntil(
      cacheUrls(data.urls)
        .catch(() => 0)
        .then((cached) => reply(event, { type: 'CACHE_URLS_DONE', cached }))
    );
    return;
  }

  if (data.type === 'DOWNLOAD_TILES' && Array.isArray(data.urls)) {
    const urls = data.urls.filter((u) => {
      try {
        return isTileUrl(new URL(u));
      } catch (_) {
        return false;
      }
    });
    event.waitUntil(
      downloadTiles(urls, (done, total) => reply(event, { type: 'TILES_PROGRESS', done, total }))
        .catch(() => ({ done: 0, total: urls.length, failed: urls.length }))
        .then((result) => reply(event, { type: 'TILES_DONE', ...result }))
    );
  }
});
