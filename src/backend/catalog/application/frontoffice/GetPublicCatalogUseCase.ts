import type { CenterRepository } from '@/backend/catalog/domain/ports/CenterRepository';
import type {
  PublicCatalog,
  PublicCenter,
  PublicService,
  ServiceLocation,
} from '@/backend/catalog/domain/types';
import type { Schedule } from '@/backend/shared/domain/value-objects/Schedule';

const MAX_PUBLIC_CATALOG_BYTES = 195_000;

interface CompactLimits {
  note: number;
  scheduleNote: number;
  subService: number;
  maxSubServices: number;
}

const DEFAULT_LIMITS: CompactLimits = {
  note: 60,
  scheduleNote: 70,
  subService: 50,
  maxSubServices: 6,
};

const TIGHT_LIMITS: CompactLimits = {
  note: 42,
  scheduleNote: 48,
  subService: 38,
  maxSubServices: 4,
};

function clipText(value: string | undefined, maxLen: number): string | undefined {
  if (!value) return undefined;
  const normalized = value.replace(/\s+/g, ' ').trim();
  if (!normalized) return undefined;
  return normalized.length > maxLen ? `${normalized.slice(0, maxLen - 1)}…` : normalized;
}

function areSchedulesEqual(a: Schedule | undefined, b: Schedule): boolean {
  if (!a) return false;
  if (Boolean(a.is24h) !== Boolean(b.is24h)) return false;
  const aSlots = a.slots ?? [];
  const bSlots = b.slots ?? [];
  if (aSlots.length !== bSlots.length) return false;
  for (let i = 0; i < aSlots.length; i++) {
    if (
      aSlots[i].day !== bSlots[i].day ||
      aSlots[i].open !== bSlots[i].open ||
      aSlots[i].close !== bSlots[i].close
    ) {
      return false;
    }
  }
  return true;
}

function compactSchedule(schedule: Schedule | undefined, limits: CompactLimits): Schedule {
  const is24h = Boolean(schedule?.is24h);
  const slots = schedule?.slots ?? [];
  const compacted: Schedule = { is24h, slots };

  const exceptionsNote = clipText(schedule?.exceptionsNote, limits.scheduleNote);
  if (exceptionsNote) {
    compacted.exceptionsNote = exceptionsNote;
  }

  if (!is24h && slots.length === 0 && schedule?.rawScheduleText) {
    const rawText = clipText(schedule.rawScheduleText, limits.scheduleNote);
    if (rawText && rawText !== exceptionsNote) {
      compacted.rawScheduleText = rawText;
    }
  }

  return compacted;
}

function compactGoogleMapsUrl(
  url: string | undefined,
  lat: number | null | undefined,
  lng: number | null | undefined
): string | undefined {
  if (!url) return undefined;
  if (url.length > 100 && typeof lat === 'number' && typeof lng === 'number') {
    return `https://maps.google.com/?q=${lat.toFixed(5)},${lng.toFixed(5)}`;
  }
  return url;
}

function compactLocation(loc: ServiceLocation, limits: CompactLimits): ServiceLocation {
  const out: ServiceLocation = {
    address: loc.address,
  };
  if (loc.label) out.label = loc.label;
  if (typeof loc.latitude === 'number') out.latitude = Number(loc.latitude.toFixed(5));
  if (typeof loc.longitude === 'number') out.longitude = Number(loc.longitude.toFixed(5));
  if (loc.district) out.district = loc.district;
  if (loc.publicTransport) out.publicTransport = loc.publicTransport;
  const gmaps = compactGoogleMapsUrl(loc.googleMapsUrl, loc.latitude, loc.longitude);
  if (gmaps) out.googleMapsUrl = gmaps;
  if (loc.schedule) out.schedule = compactSchedule(loc.schedule, limits);
  const notes = clipText(loc.notes, limits.note);
  if (notes) out.notes = notes;
  return out;
}

function compactService(service: PublicService, limits: CompactLimits): PublicService {
  const schedule = compactSchedule(service.schedule, limits);
  const subServices = (service.subServices ?? [])
    .slice(0, limits.maxSubServices)
    .map((item) => clipText(item, limits.subService))
    .filter((item): item is string => Boolean(item));

  const out: PublicService = {
    id: service.id,
    category: service.category,
    subServices,
    schedule,
    appointmentPolicy: service.appointmentPolicy,
    womenPolicy: service.womenPolicy,
    petPolicy: service.petPolicy,
  };

  if (service.name) out.name = service.name;
  const appointmentNotes = clipText(service.appointmentNotes, limits.note);
  if (appointmentNotes) out.appointmentNotes = appointmentNotes;
  if (typeof service.waitingList === 'boolean') out.waitingList = service.waitingList;
  if (typeof service.healthCardRequired === 'boolean') {
    out.healthCardRequired = service.healthCardRequired;
  }
  const documentationNotes = clipText(service.documentationNotes, limits.note);
  if (documentationNotes) out.documentationNotes = documentationNotes;

  if (
    service.womenSchedule &&
    service.womenPolicy !== 'none' &&
    !areSchedulesEqual(service.womenSchedule, service.schedule)
  ) {
    out.womenSchedule = compactSchedule(service.womenSchedule, limits);
  }
  const womenNotes = clipText(service.womenNotes, limits.note);
  if (womenNotes) out.womenNotes = womenNotes;

  if (
    service.petSchedule &&
    service.petPolicy !== 'not_allowed' &&
    !areSchedulesEqual(service.petSchedule, service.schedule)
  ) {
    out.petSchedule = compactSchedule(service.petSchedule, limits);
  }
  const petNotes = clipText(service.petNotes, limits.note);
  if (petNotes) out.petNotes = petNotes;

  if (service.locations && service.locations.length > 0) {
    out.locations = service.locations.map((loc) => compactLocation(loc, limits));
  }

  const publicNotes = clipText(service.publicNotes, limits.note);
  if (
    publicNotes &&
    !subServices.includes(publicNotes) &&
    publicNotes !== schedule.exceptionsNote &&
    publicNotes !== schedule.rawScheduleText
  ) {
    out.publicNotes = publicNotes;
  }

  return out;
}

function compactCenter(center: PublicCenter, limits: CompactLimits): PublicCenter {
  const out: PublicCenter = {
    id: center.id,
    name: center.name,
    address: center.address,
    city: center.city || 'Barcelona',
    latitude: typeof center.latitude === 'number' ? Number(center.latitude.toFixed(5)) : null,
    longitude: typeof center.longitude === 'number' ? Number(center.longitude.toFixed(5)) : null,
    district: center.district,
    socialServicesBlock: center.socialServicesBlock,
    services: center.services.map((s) => compactService(s, limits)),
  };

  if (center.postalCode) out.postalCode = center.postalCode;
  if (center.publicTransport) out.publicTransport = center.publicTransport;
  const gmaps = compactGoogleMapsUrl(center.googleMapsUrl, center.latitude, center.longitude);
  if (gmaps) out.googleMapsUrl = gmaps;
  if (center.publicPhone) out.publicPhone = center.publicPhone;
  if (center.publicEmail) out.publicEmail = center.publicEmail;
  if (center.publicWebsite) out.publicWebsite = center.publicWebsite;
  if (center.lastReviewedAt) out.lastReviewedAt = center.lastReviewedAt.slice(0, 10);

  return out;
}

function compactCatalog(raw: PublicCatalog, limits: CompactLimits): PublicCatalog {
  const centers = raw.centers.map((c) => compactCenter(c, limits));
  const socialServices = raw.socialServices.map((c) => compactCenter(c, limits));
  return {
    version: raw.version,
    generatedAt: raw.generatedAt,
    districts: raw.districts,
    centers,
    socialServices,
  };
}

/**
 * Caso de uso público para servir el catálogo local-first (< 200 KB) sin PII ni servicios de derivación.
 */
export class GetPublicCatalogUseCase {
  constructor(private readonly centerRepo: CenterRepository) {}

  execute(): PublicCatalog {
    const raw = this.centerRepo.getPublicCatalog();
    const compacted = compactCatalog(raw, DEFAULT_LIMITS);
    const sizeBytes = new TextEncoder().encode(JSON.stringify(compacted)).length;
    if (sizeBytes <= MAX_PUBLIC_CATALOG_BYTES) {
      return compacted;
    }
    return compactCatalog(raw, TIGHT_LIMITS);
  }
}
