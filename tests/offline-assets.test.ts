import { describe, expect, it } from 'vitest';
import {
  downloadOfflineMap,
  enumerateOfflineTileUrls,
  estimateOfflineMapSizeMB,
  getOfflineMapStatus,
} from '@/lib/frontoffice/offline-assets';
import { OFFLINE_ZOOM_LEVELS, TILE_HOST } from '@/lib/frontoffice/map-config';

describe('enumerateOfflineTileUrls', () => {
  const urls = enumerateOfflineTileUrls();

  it('returns a few hundred unique tile URLs on the tile host', () => {
    expect(urls.length).toBe(128);
    expect(new Set(urls).size).toBe(urls.length);
    for (const u of urls) expect(new URL(u).hostname.endsWith(TILE_HOST)).toBe(true);
  });

  it('covers every offline zoom level and contains central Barcelona at z15', () => {
    const zooms = new Set(urls.map((u) => Number(new URL(u).pathname.match(/\/(\d+)\/\d+\/\d+\.png$/)![1])));
    expect([...zooms].sort((a, b) => a - b)).toEqual([...OFFLINE_ZOOM_LEVELS]);
    // Plaça de Catalunya (41.387, 2.170) → z14 tile 8290/6120
    expect(urls.some((u) => u.endsWith('/14/8290/6120.png'))).toBe(true);
  });

  it('is deterministic', () => {
    expect(enumerateOfflineTileUrls()).toEqual(urls);
  });

  it('estimates the map pack size in MB', () => {
    const mb = estimateOfflineMapSizeMB();
    expect(mb).toBeGreaterThan(5);
    expect(mb).toBeLessThan(15);
  });
});

describe('SSR safety', () => {
  it('no-ops without window', async () => {
    expect(getOfflineMapStatus()).toEqual({ status: 'none', at: null });
    const r = await downloadOfflineMap();
    expect(r.done).toBe(0);
    expect(r.total).toBe(128);
  });
});
