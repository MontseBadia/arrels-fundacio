import type { PublicCatalog } from '@/backend/catalog/domain/types';

export interface StoredCatalogSnapshot {
  catalog: PublicCatalog;
  syncedAt: string;
}

const DB_NAME = 'arrels-street-guide';
const DB_VERSION = 1;
const STORE_NAME = 'catalog';
const RECORD_KEY = 'latest';
const LOCAL_STORAGE_KEY = 'arrels-street-guide-catalog-v1';

let memoryFallback: StoredCatalogSnapshot | null = null;

function openCatalogDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window) || !window.indexedDB) {
      reject(new Error('IndexedDB no disponible'));
      return;
    }
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Error abriendo IndexedDB'));
  });
}

async function writeToIndexedDb(snapshot: StoredCatalogSnapshot): Promise<void> {
  const db = await openCatalogDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(snapshot, RECORD_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Error guardando en IndexedDB'));
    });
  } finally {
    db.close();
  }
}

async function readFromIndexedDb(): Promise<StoredCatalogSnapshot | null> {
  const db = await openCatalogDb();
  try {
    return await new Promise<StoredCatalogSnapshot | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(RECORD_KEY);
      req.onsuccess = () => {
        const val = req.result as StoredCatalogSnapshot | undefined;
        resolve(val && val.catalog ? val : null);
      };
      req.onerror = () => reject(req.error ?? new Error('Error leyendo IndexedDB'));
    });
  } finally {
    db.close();
  }
}

export async function saveCatalogOffline(
  catalog: PublicCatalog,
  syncedAt: string = new Date().toISOString()
): Promise<StoredCatalogSnapshot> {
  const snapshot: StoredCatalogSnapshot = { catalog, syncedAt };
  memoryFallback = snapshot;

  try {
    await writeToIndexedDb(snapshot);
  } catch {
    // Fallback silencioso a localStorage si IndexedDB falla o está bloqueado
  }

  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(snapshot));
    }
  } catch {
    // Ignorar errores de cuota de localStorage
  }

  return snapshot;
}

export async function loadCatalogOffline(): Promise<StoredCatalogSnapshot | null> {
  try {
    const idbData = await readFromIndexedDb();
    if (idbData) {
      memoryFallback = idbData;
      return idbData;
    }
  } catch {
    // Continuar con fallback localStorage
  }

  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as StoredCatalogSnapshot;
        if (parsed && parsed.catalog) {
          memoryFallback = parsed;
          return parsed;
        }
      }
    }
  } catch {
    // Ignorar JSON corrupto o bloqueo de storage
  }

  return memoryFallback;
}

export async function syncPublicCatalog(
  fetcher: typeof fetch = fetch
): Promise<{ snapshot: StoredCatalogSnapshot; fromCache: boolean }> {
  try {
    const res = await fetcher('/api/public/catalog', {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const catalog = (await res.json()) as PublicCatalog;
    const snapshot = await saveCatalogOffline(catalog);
    return { snapshot, fromCache: false };
  } catch (err) {
    const cached = await loadCatalogOffline();
    if (cached) {
      return { snapshot: cached, fromCache: true };
    }
    throw err;
  }
}
