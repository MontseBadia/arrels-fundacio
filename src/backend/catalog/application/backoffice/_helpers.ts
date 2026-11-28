import type { ZodError } from 'zod';
import { ValidationError } from '@/backend/shared/domain/errors/DomainError';
import { resolveDistrict } from '@/backend/shared/domain/value-objects/District';
import { centerInternalDataSchema, centerSchema } from '../../domain/schemas';
import type { Center, CenterInternalData, Service } from '../../domain/types';

export function randomHex(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function generateExternalToken(): string {
  return `tok-${randomHex(16)}`;
}

export function generateCenterId(name?: string): string {
  const base = (name ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);
  return `ctr-${base || 'recurs'}-${randomHex(4)}`;
}

export function formatZodError(error: ZodError): string {
  return error.issues
    .map((issue) => {
      const path = issue.path.length > 0 ? `${issue.path.join('.')}: ` : '';
      return `${path}${issue.message}`;
    })
    .join('; ');
}

export function normalizeAndValidateCenter(
  raw: unknown,
  options: { forcedId?: string } = {}
): Center {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new ValidationError('Datos del centro inválidos');
  }

  const record = { ...(raw as Record<string, unknown>) };
  const centerId =
    options.forcedId ??
    (typeof record.id === 'string' && record.id.trim().length > 0
      ? record.id.trim()
      : generateCenterId(typeof record.name === 'string' ? record.name : undefined));

  record.id = centerId;

  const lat = typeof record.latitude === 'number' ? record.latitude : null;
  const lng = typeof record.longitude === 'number' ? record.longitude : null;
  const postalCode = typeof record.postalCode === 'string' ? record.postalCode : undefined;
  const address = typeof record.address === 'string' ? record.address : undefined;

  if (typeof record.district !== 'string' || record.district.trim().length === 0) {
    record.district = resolveDistrict(lat, lng, postalCode, address);
  }

  if (Array.isArray(record.services)) {
    record.services = record.services.map((srv, index) => {
      if (!srv || typeof srv !== 'object' || Array.isArray(srv)) return srv;
      const s = { ...(srv as Record<string, unknown>) };
      if (typeof s.id !== 'string' || s.id.trim().length === 0) {
        const cat = typeof s.category === 'string' ? s.category : 'srv';
        s.id = `${centerId}-${cat}-${index + 1}-${randomHex(2)}`;
      }
      return s;
    });
  }

  const parsed = centerSchema.safeParse(record);
  if (!parsed.success) {
    throw new ValidationError(`Validación de centro fallida: ${formatZodError(parsed.error)}`);
  }

  return parsed.data;
}

export function normalizeInternalData(raw: unknown): CenterInternalData {
  if (raw === undefined || raw === null) return {};
  const parsed = centerInternalDataSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ValidationError(`Validación de datos internos fallida: ${formatZodError(parsed.error)}`);
  }
  return parsed.data;
}

function sanitizePublicService(service: Service): Service {
  return {
    id: service.id,
    category: service.category,
    name: service.name,
    subServices: service.subServices ?? [],
    accessType: service.accessType,
    status: service.status,
    schedule: service.schedule,
    appointmentPolicy: service.appointmentPolicy,
    appointmentNotes: service.appointmentNotes,
    waitingList: service.waitingList,
    healthCardRequired: service.healthCardRequired,
    documentationNotes: service.documentationNotes,
    womenPolicy: service.womenPolicy,
    womenSchedule: service.womenSchedule,
    womenNotes: service.womenNotes,
    petPolicy: service.petPolicy,
    petSchedule: service.petSchedule,
    petNotes: service.petNotes,
    locations: service.locations,
    publicNotes: service.publicNotes,
  };
}

/**
 * Copia explícitamente solo las propiedades públicas canónicas de `Center`,
 * descartando cualquier clave interna o metadato ajeno.
 */
export function sanitizeCenterPublicFields(center: Center): Center {
  return {
    id: center.id,
    name: center.name,
    address: center.address,
    postalCode: center.postalCode,
    city: center.city || 'Barcelona',
    latitude: center.latitude,
    longitude: center.longitude,
    district: center.district,
    publicTransport: center.publicTransport,
    googleMapsUrl: center.googleMapsUrl,
    publicPhone: center.publicPhone,
    publicEmail: center.publicEmail,
    publicWebsite: center.publicWebsite,
    socialServicesBlock: center.socialServicesBlock,
    status: center.status,
    lastReviewedAt: center.lastReviewedAt,
    services: (center.services ?? []).map(sanitizePublicService),
  };
}
