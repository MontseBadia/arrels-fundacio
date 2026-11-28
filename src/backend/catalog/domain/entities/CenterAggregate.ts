import type {
  Center,
  CenterStatus,
  PublicCenter,
  PublicService,
  Service,
  ServiceStatus,
} from '../types';

function toPublicService(service: Service): PublicService {
  return {
    id: service.id,
    category: service.category,
    name: service.name,
    subServices: service.subServices ?? [],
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
 * Aggregate Root del Bounded Context Catalog.
 * Encapsula invariantes de proyección pública y transiciones de estado.
 */
export class CenterAggregate {
  private constructor(private readonly center: Center) {}

  static fromCenter(center: Center): CenterAggregate {
    return new CenterAggregate(center);
  }

  get value(): Center {
    return this.center;
  }

  /**
   * Proyección pública estricta:
   * - Excluye centros inactivos o draft_only.
   * - Excluye servicios con derivación obligatoria (referral_required) o inactivos.
   * - Nunca expone campos internos ni revisiones pendientes.
   * - Mantiene siempre visibles los recursos activos del bloque Servicios Sociales (SIS/SAIER/CUESB).
   */
  toPublicProjection(): PublicCenter | null {
    if (this.center.status !== 'active') return null;

    const directServices = (this.center.services ?? [])
      .filter((s) => s.status === 'active' && s.accessType === 'direct_access')
      .map(toPublicService);

    const isSocialBlock =
      this.center.socialServicesBlock && this.center.socialServicesBlock !== 'none';

    if (directServices.length === 0 && !isSocialBlock) {
      return null;
    }

    return {
      id: this.center.id,
      name: this.center.name,
      address: this.center.address,
      postalCode: this.center.postalCode,
      city: this.center.city || 'Barcelona',
      latitude: this.center.latitude,
      longitude: this.center.longitude,
      district: this.center.district,
      publicTransport: this.center.publicTransport,
      googleMapsUrl: this.center.googleMapsUrl,
      publicPhone: this.center.publicPhone,
      publicEmail: this.center.publicEmail,
      publicWebsite: this.center.publicWebsite,
      socialServicesBlock: this.center.socialServicesBlock,
      lastReviewedAt: this.center.lastReviewedAt,
      services: directServices,
    };
  }

  withToggledStatus(nextCenterStatus?: CenterStatus, serviceId?: string, serviceStatus?: ServiceStatus): CenterAggregate {
    const updated: Center = {
      ...this.center,
      status: nextCenterStatus ?? this.center.status,
      services:
        serviceId && serviceStatus
          ? this.center.services.map((s) => (s.id === serviceId ? { ...s, status: serviceStatus } : s))
          : this.center.services,
    };
    return new CenterAggregate(updated);
  }
}

export function toPublicCenter(center: Center | null): PublicCenter | null {
  if (!center) return null;
  return CenterAggregate.fromCenter(center).toPublicProjection();
}
