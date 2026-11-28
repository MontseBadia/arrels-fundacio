/**
 * Precarga la caché de teselas del mapa base del PDF (data/map-tiles) para que el servidor pueda
 * generar guías con callejero real sin acceso a internet.
 *
 * Calienta el mapa base en color (`estandard`) en data/map-tiles/estandard/.
 *
 * 1. Genera la guía completa en es/ca/en: descarga exactamente las teselas del mapa general
 *    (pág. 1) y del mapa ampliado del centro (pág. 2).
 * 2. Cubre además todo Barcelona a los zooms habituales, para las guías filtradas.
 *
 * Uso: npm run prefetch:pdf-tiles
 */
import { createFrontofficeContainer } from '@/backend/infrastructure/frontoffice-container';
import { closeSqliteDb } from '@/backend/infrastructure/persistence/sqlite/SqliteConnection';
import {
  loadTiles,
  mercX,
  mercY,
  resetTileNetworkState,
  TILE_STYLE,
  tileCacheDir,
  type TileRef,
} from '@/backend/infrastructure/pdf/pdf-tiles';

const BARCELONA = { minLat: 41.315, maxLat: 41.475, minLng: 2.05, maxLng: 2.235 };
const ZOOMS = [11, 12, 13, 14, 15];
const BATCH = 48;

function tilesFor(z: number): TileRef[] {
  const n = 2 ** z;
  const x0 = Math.floor(mercX(BARCELONA.minLng) * n);
  const x1 = Math.floor(mercX(BARCELONA.maxLng) * n);
  const y0 = Math.floor(mercY(BARCELONA.maxLat) * n);
  const y1 = Math.floor(mercY(BARCELONA.minLat) * n);
  const out: TileRef[] = [];
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) out.push({ z, x, y });
  return out;
}

async function main() {
  console.log(`Caché de teselas: ${tileCacheDir()}`);
  const container = createFrontofficeContainer();
  for (const lang of ['es', 'ca', 'en'] as const) {
    resetTileNetworkState();
    await container.generateGuidePdfUseCase.execute({ mode: 'full', lang });
    console.log(`Guía completa (${lang}): teselas de las págs. 1 y 2 listas`);
  }

  let failed = 0;
  for (const z of ZOOMS) {
    const tiles = tilesFor(z);
    let ok = 0;
    for (let i = 0; i < tiles.length; i += BATCH) {
      const batch = tiles.slice(i, i + BATCH);
      resetTileNetworkState();
      if (await loadTiles(batch)) ok += batch.length;
      else {
        // Reintento una a una para contar cuáles faltan
        for (const t of batch) {
          resetTileNetworkState();
          if (await loadTiles([t])) ok++;
        }
      }
    }
    failed += tiles.length - ok;
    console.log(`${TILE_STYLE} z${z}: ${ok}/${tiles.length} teselas`);
  }
  closeSqliteDb();
  if (failed > 0) {
    console.error(`${failed} teselas no se pudieron descargar (¿sin internet?). Esos mapas usarán el esquema vectorial.`);
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
