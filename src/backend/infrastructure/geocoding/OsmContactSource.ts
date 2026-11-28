import type {
  PlaceContactQuery,
  PlaceContacts,
  PlaceContactSource,
} from '@/backend/catalog/domain/ports/PlaceContactPort';
import {
  distanceMeters,
  nameSimilarity,
  normalizeEmail,
  normalizePhone,
  normalizeWebsite,
} from '@/backend/catalog/domain/services/ContactExtraction';

type OsmTags = Record<string, string | undefined>;

interface Candidate {
  name: string;
  lat: number;
  lng: number;
  tags: OsmTags;
}

const USER_AGENT =
  process.env.GEOCODER_USER_AGENT || 'ArrelsGuiaDeCalle/1.0 (backoffice; https://www.arrelsfundacio.org)';
const NOMINATIM = process.env.GEOCODER_NOMINATIM_URL || 'https://nominatim.openstreetmap.org';
const OVERPASS_ENDPOINTS = (
  process.env.GEOCODER_OVERPASS_URLS ||
  'https://overpass-api.de/api/interpreter,https://maps.mail.ru/osm/tools/overpass/api/interpreter'
)
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const MIN_NAME_SIMILARITY = 0.5;
const MAX_DISTANCE_M = 150;

function contactsFromTags(tags: OsmTags): PlaceContacts {
  const phone = tags['contact:phone'] ?? tags.phone ?? tags['contact:mobile'] ?? tags.mobile;
  const email = tags['contact:email'] ?? tags.email;
  const website = tags['contact:website'] ?? tags.website ?? tags.url;
  return {
    phone: phone ? normalizePhone(phone) : undefined,
    email: email ? normalizeEmail(email) : undefined,
    website: website ? normalizeWebsite(website) : undefined,
  };
}

function hasAny(c: PlaceContacts): boolean {
  return Boolean(c.phone || c.email || c.website);
}

async function fetchJson<T>(url: string, init: RequestInit, timeoutMs: number): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal, cache: 'no-store' });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Busca etiquetas de contacto (phone/email/website) en OpenStreetMap:
 * 1) Nominatim por nombre acotado a la zona (rápido),
 * 2) Overpass alrededor de las coordenadas (más completo, a veces lento).
 * Solo acepta POIs cuyo nombre se parezca al del recurso para no coger el bar de al lado.
 */
export class OsmContactSource implements PlaceContactSource {
  readonly id = 'openstreetmap' as const;

  async find(query: PlaceContactQuery): Promise<PlaceContacts | null> {
    if (!query.name?.trim()) return null;
    const candidates = [
      ...(await this.nominatimCandidates(query)),
    ];
    let best = this.pickBest(candidates, query);
    if (!best || !(best.phone && best.email && best.website)) {
      const more = this.pickBest(await this.overpassCandidates(query), query);
      best = more ? { ...more, ...Object.fromEntries(Object.entries(best ?? {}).filter(([, v]) => v)) } : best;
    }
    return best && hasAny(best) ? best : null;
  }

  private pickBest(candidates: Candidate[], query: PlaceContactQuery): PlaceContacts | null {
    let bestScore = -Infinity;
    let best: PlaceContacts | null = null;
    for (const c of candidates) {
      const contacts = contactsFromTags(c.tags);
      if (!hasAny(contacts)) continue;
      const similarity = nameSimilarity(query.name ?? '', c.name);
      const distance = distanceMeters(query.latitude, query.longitude, c.lat, c.lng);
      if (similarity < MIN_NAME_SIMILARITY || distance > MAX_DISTANCE_M) continue;
      const score = similarity * 2 - distance / MAX_DISTANCE_M;
      if (score > bestScore) {
        bestScore = score;
        best = contacts;
      }
    }
    return best;
  }

  private async nominatimCandidates(q: PlaceContactQuery): Promise<Candidate[]> {
    const d = 0.004; // ~400 m
    const params = new URLSearchParams({
      q: q.name ?? '',
      format: 'jsonv2',
      extratags: '1',
      limit: '5',
      bounded: '1',
      viewbox: `${q.longitude - d},${q.latitude + d},${q.longitude + d},${q.latitude - d}`,
    });
    const results = await fetchJson<
      Array<{ lat: string; lon: string; name?: string; extratags?: OsmTags }>
    >(`${NOMINATIM}/search?${params}`, { headers: { 'User-Agent': USER_AGENT } }, 5000);
    return (results ?? [])
      .filter((r) => r.name && r.extratags)
      .map((r) => ({ name: r.name!, lat: Number(r.lat), lng: Number(r.lon), tags: r.extratags! }));
  }

  private async overpassCandidates(q: PlaceContactQuery): Promise<Candidate[]> {
    const around = `around:${MAX_DISTANCE_M},${q.latitude},${q.longitude}`;
    const body = new URLSearchParams({
      data: `[out:json][timeout:8];(nwr(${around})[name][~"^(contact:)?(phone|email|website|mobile)$|^url$"~"."];);out tags center 40;`,
    });
    for (const endpoint of OVERPASS_ENDPOINTS) {
      const json = await fetchJson<{
        elements?: Array<{ lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: OsmTags }>;
      }>(
        endpoint,
        {
          method: 'POST',
          headers: { 'User-Agent': USER_AGENT, 'content-type': 'application/x-www-form-urlencoded' },
          body,
        },
        6000
      );
      if (json?.elements) {
        return json.elements
          .map((e) => ({
            name: e.tags?.name ?? '',
            lat: e.lat ?? e.center?.lat ?? NaN,
            lng: e.lon ?? e.center?.lon ?? NaN,
            tags: e.tags ?? {},
          }))
          .filter((c) => c.name && Number.isFinite(c.lat));
      }
    }
    return [];
  }
}
