import type { Center, FieldDiff, Revision, Service } from '../types';

function stableSerialize(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value !== 'object') return String(value);
  if (Array.isArray(value)) return `[${value.map(stableSerialize).join(',')}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${k}:${stableSerialize(obj[k])}`).join(',')}}`;
}

export interface CenterDiffResult {
  diffs: FieldDiff[];
  diffScore: number;
  isNewCenter: boolean;
}

const CENTER_FIELD_RULES: Array<{ key: keyof Center; label: string; weight: number }> = [
  { key: 'address', label: 'Dirección', weight: 15 },
  { key: 'district', label: 'Distrito', weight: 15 },
  { key: 'latitude', label: 'Latitud', weight: 15 },
  { key: 'longitude', label: 'Longitud', weight: 15 },
  { key: 'status', label: 'Estado del centro', weight: 15 },
  { key: 'socialServicesBlock', label: 'Bloque Servicios Sociales', weight: 15 },
  { key: 'name', label: 'Nombre', weight: 8 },
  { key: 'postalCode', label: 'Código postal', weight: 8 },
  { key: 'publicTransport', label: 'Transporte público', weight: 8 },
  { key: 'googleMapsUrl', label: 'Enlace Google Maps', weight: 8 },
  { key: 'publicPhone', label: 'Teléfono público', weight: 8 },
  { key: 'publicEmail', label: 'Email público', weight: 8 },
  { key: 'publicWebsite', label: 'Web pública', weight: 8 },
];

const SERVICE_FIELD_RULES: Array<{ key: keyof Service; label: string; weight: number }> = [
  { key: 'accessType', label: 'Tipo de acceso', weight: 15 },
  { key: 'status', label: 'Estado del servicio', weight: 15 },
  { key: 'schedule', label: 'Horario', weight: 12 },
  { key: 'womenPolicy', label: 'Servicio para mujeres', weight: 8 },
  { key: 'womenSchedule', label: 'Horario para mujeres', weight: 8 },
  { key: 'petPolicy', label: 'Política de mascotas', weight: 8 },
  { key: 'petSchedule', label: 'Horario para mascotas', weight: 8 },
  { key: 'appointmentPolicy', label: 'Cita previa', weight: 8 },
  { key: 'appointmentNotes', label: 'Cómo pedir cita', weight: 6 },
  { key: 'subServices', label: 'Sub-servicios', weight: 6 },
  { key: 'locations', label: 'Ubicaciones adicionales', weight: 8 },
  { key: 'publicNotes', label: 'Notas públicas', weight: 4 },
];

export function computeCenterDiff(published: Center | null, proposed: Center): CenterDiffResult {
  if (!published) {
    const serviceCount = proposed.services?.length ?? 0;
    const score = 100 + serviceCount * 15;
    return {
      isNewCenter: true,
      diffScore: score,
      diffs: [
        {
          path: 'center',
          label: `Alta nueva (${serviceCount} servicios)`,
          changeType: 'added',
          weight: score,
          after: proposed.name,
        },
      ],
    };
  }

  const diffs: FieldDiff[] = [];

  for (const rule of CENTER_FIELD_RULES) {
    const before = published[rule.key];
    const after = proposed[rule.key];
    if (stableSerialize(before) !== stableSerialize(after)) {
      diffs.push({
        path: `center.${String(rule.key)}`,
        label: rule.label,
        changeType: 'modified',
        weight: rule.weight,
        before,
        after,
      });
    }
  }

  const pubServices = new Map<string, Service>();
  for (const s of published.services ?? []) pubServices.set(s.id, s);
  const propServices = new Map<string, Service>();
  for (const s of proposed.services ?? []) propServices.set(s.id, s);

  for (const [id, s] of propServices.entries()) {
    const oldS = pubServices.get(id);
    if (!oldS) {
      diffs.push({
        path: `services.${id}`,
        label: `Servicio añadido: ${s.category}`,
        changeType: 'added',
        weight: 20,
        after: s,
      });
      continue;
    }

    for (const rule of SERVICE_FIELD_RULES) {
      const before = oldS[rule.key];
      const after = s[rule.key];
      if (stableSerialize(before) !== stableSerialize(after)) {
        diffs.push({
          path: `services.${id}.${String(rule.key)}`,
          label: `${s.category} · ${rule.label}`,
          changeType: 'modified',
          weight: rule.weight,
          before,
          after,
        });
      }
    }
  }

  for (const [id, oldS] of pubServices.entries()) {
    if (!propServices.has(id)) {
      diffs.push({
        path: `services.${id}`,
        label: `Servicio eliminado: ${oldS.category}`,
        changeType: 'removed',
        weight: 20,
        before: oldS,
      });
    }
  }

  return {
    isNewCenter: false,
    diffs,
    diffScore: diffs.reduce((acc, d) => acc + d.weight, 0),
  };
}

export function sortPendingRevisions(a: Revision, b: Revision): number {
  if (b.diffScore !== a.diffScore) {
    return b.diffScore - a.diffScore;
  }
  return a.createdAt.localeCompare(b.createdAt);
}
