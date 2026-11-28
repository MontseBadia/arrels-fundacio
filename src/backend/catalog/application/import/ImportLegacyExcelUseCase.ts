import { resolveDistrict } from '@/backend/shared/domain/value-objects/District';
import type {
  AccessType,
  AppointmentPolicy,
  PetPolicy,
  ServiceCategory,
  SocialServicesBlock,
  WomenPolicy,
} from '@/backend/shared/domain/value-objects/Policies';
import { parseFreeTextSchedule } from '@/backend/shared/domain/value-objects/Schedule';
import type { CenterRepository } from '../../domain/ports/CenterRepository';
import type { RevisionRepository } from '../../domain/ports/RevisionRepository';
import type { SnapshotRepository } from '../../domain/ports/SnapshotRepository';
import type { SpreadsheetReaderPort } from '../../domain/ports/SpreadsheetReaderPort';
import { computeCenterDiff } from '../../domain/services/CenterDiffService';
import type { Center, CenterInternalData, Service, ServiceLocation } from '../../domain/types';

export interface ExcelImportSummary {
  totalRows: number;
  skippedTestRows: number;
  deduplicatedCenters: number;
  publishedCenters: number;
  pendingRevisions: number;
}

function cleanStr(val: unknown): string {
  if (val === null || val === undefined) return '';
  return String(val).replace(/\s+/g, ' ').trim();
}

function isGarbageOrTestRow(name: string, address: string, notes: string): boolean {
  const combined = `${name} ${notes}`.toLowerCase();
  if (!name || name.length < 2) return true;
  if (/prova duplicat|test\b|asdf|sdfdsf|xcfsdf|cvcvcv/i.test(combined)) return true;
  if (!address && !/sis|saier|cuesb|creu roja/i.test(name.toLowerCase())) return true;
  return false;
}

function parseCoordinates(raw: string): { lat: number | null; lng: number | null } {
  const match = raw.match(/(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,2}\.\d+)/);
  if (!match) return { lat: null, lng: null };
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  if (lat < 40 || lat > 43 || lng < 1 || lng > 4) return { lat: null, lng: null };
  return { lat, lng };
}

function parseAccessType(flagVal: string, mandatoryRefVal?: string): { offered: boolean; accessType: AccessType } {
  const f = flagVal.toLowerCase();
  if (!f || f === 'no') return { offered: false, accessType: 'direct_access' };
  if (f.includes('derivaci') || mandatoryRefVal?.toLowerCase() === 'sí' || mandatoryRefVal?.toLowerCase() === 'si') {
    return { offered: true, accessType: 'referral_required' };
  }
  if (f.includes('accés directe') || f.includes('acceso directo') || f === 'sí' || f === 'si') {
    return { offered: true, accessType: 'direct_access' };
  }
  return { offered: true, accessType: 'direct_access' };
}

function parseWomenPolicy(raw: string): WomenPolicy {
  const lower = raw.toLowerCase();
  if (!lower || lower === 'no' || lower.includes('no ho sap')) return 'none';
  if (lower.includes('exclusiu') || lower.includes('exclusivo') || lower.includes('atenció a les dones')) {
    return 'women_only';
  }
  if (lower.includes('separat') || lower.includes('específic') || lower.includes('dones')) {
    return 'separate_space_or_hours';
  }
  return 'none';
}

function parsePetPolicy(raw: string): PetPolicy {
  const lower = raw.toLowerCase();
  if (!lower || lower === 'no' || lower.includes('no ho especifica')) return 'not_allowed';
  if (lower.includes('porta') || lower.includes('fora') || lower.includes('lligat')) return 'wait_outside';
  if (lower.includes('emportar') || lower.includes('llevar')) return 'takeaway_only';
  if (lower.includes('restric')) return 'restricted';
  if (lower.startsWith('sí') || lower.startsWith('si')) return 'allowed_inside';
  return 'not_allowed';
}

function parseAppointmentPolicy(raw: string): AppointmentPolicy {
  const lower = raw.toLowerCase();
  if (!lower || lower === 'no') return 'none';
  if (lower.includes('educador')) return 'in_person_educator';
  if (lower.includes('altre dia') || lower.includes('presencial')) return 'in_person_other_day';
  if (lower.includes('telèfon') || lower.includes('web')) return 'phone_or_web';
  if (lower.includes('urgència') || lower.includes('depèn')) return 'depends_on_urgency';
  return 'none';
}

function detectSocialBlock(col100: string, name: string): SocialServicesBlock {
  const text = `${col100} ${name}`.toUpperCase();
  if (text.includes('CUESB')) return 'CUESB';
  if (text.includes('SAIER')) return 'SAIER';
  if (text.includes('SIS ') || text.includes('(SIS)') || text.includes("SERVEI D'INSERCIÓ SOCIAL")) return 'SIS';
  return 'none';
}

function slugifyId(name: string): string {
  const base = name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 42);
  return `ctr-${base || 'recurs'}`;
}

function deterministicToken(seed: string): string {
  // Generador determinista simple sin dependencias de Node para mantenerse en application/
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const part1 = (h >>> 0).toString(16).padStart(8, '0');
  const part2 = Math.abs(Math.imul(h, 31)).toString(16).padStart(8, '0');
  return `tok-${part1}${part2}`;
}

function extractServicesFromRow(row: string[], centerId: string): Service[] {
  const services: Service[] = [];

  const addService = (
    category: ServiceCategory,
    offered: boolean,
    accessType: AccessType,
    opts: {
      subServices?: string[];
      scheduleRaw?: string;
      appointmentRaw?: string;
      appointmentNotes?: string;
      waitingListRaw?: string;
      womenRaw?: string;
      womenScheduleRaw?: string;
      petRaw?: string;
      petScheduleRaw?: string;
      notes?: string;
      healthCardRaw?: string;
      locations?: ServiceLocation[];
    }
  ) => {
    if (!offered) return;
    services.push({
      id: `${centerId}-${category}`,
      category,
      subServices: opts.subServices ?? [],
      accessType,
      status: 'active',
      schedule: parseFreeTextSchedule(opts.scheduleRaw),
      appointmentPolicy: parseAppointmentPolicy(opts.appointmentRaw ?? ''),
      appointmentNotes: cleanStr(opts.appointmentNotes) || undefined,
      waitingList:
        opts.waitingListRaw?.toLowerCase() === 'sí' || opts.waitingListRaw?.toLowerCase() === 'si'
          ? true
          : opts.waitingListRaw?.toLowerCase() === 'no'
            ? false
            : null,
      healthCardRequired:
        opts.healthCardRaw?.toLowerCase() === 'sí' || opts.healthCardRaw?.toLowerCase() === 'si'
          ? true
          : opts.healthCardRaw?.toLowerCase() === 'no'
            ? false
            : null,
      womenPolicy: parseWomenPolicy(opts.womenRaw ?? ''),
      womenSchedule: opts.womenScheduleRaw ? parseFreeTextSchedule(opts.womenScheduleRaw) : undefined,
      petPolicy: parsePetPolicy(opts.petRaw ?? ''),
      petSchedule: opts.petScheduleRaw ? parseFreeTextSchedule(opts.petScheduleRaw) : undefined,
      locations: opts.locations && opts.locations.length > 0 ? opts.locations : undefined,
      publicNotes: cleanStr(opts.notes) || undefined,
    });
  };

  {
    const { offered, accessType } = parseAccessType(cleanStr(row[12]), cleanStr(row[14]));
    addService('dormir', offered, accessType, {
      scheduleRaw: cleanStr(row[13]),
      waitingListRaw: cleanStr(row[15]),
      appointmentRaw: cleanStr(row[16]),
      appointmentNotes: cleanStr(row[17]),
      womenRaw: cleanStr(row[18]),
      womenScheduleRaw: cleanStr(row[19]),
      petRaw: cleanStr(row[20]),
      petScheduleRaw: cleanStr(row[101]),
      notes: cleanStr(row[21]),
    });
  }

  {
    const offered = cleanStr(row[22]).toLowerCase().startsWith('sí') || cleanStr(row[22]).toLowerCase() === 'si';
    addService('descansar', offered, 'direct_access', {
      scheduleRaw: cleanStr(row[23]),
      appointmentRaw: cleanStr(row[24]),
      appointmentNotes: cleanStr(row[25]),
      womenRaw: cleanStr(row[26]),
      womenScheduleRaw: cleanStr(row[27]),
      petRaw: cleanStr(row[28]),
      petScheduleRaw: cleanStr(row[102]),
      notes: cleanStr(row[29]),
    });
  }

  {
    const { offered, accessType } = parseAccessType(cleanStr(row[30]), cleanStr(row[31]));
    const meals = cleanStr(row[32]).split(/\n|\//).map((s) => s.trim()).filter(Boolean);
    const extraNote = [cleanStr(row[34]), cleanStr(row[35]), cleanStr(row[39])].filter(Boolean).join(' · ');
    addService('alimentacion', offered, accessType, {
      subServices: meals,
      scheduleRaw: cleanStr(row[33]),
      appointmentRaw: cleanStr(row[36]),
      appointmentNotes: cleanStr(row[37]),
      petRaw: cleanStr(row[38]),
      petScheduleRaw: cleanStr(row[103]),
      notes: extraNote,
    });
  }

  {
    const { offered, accessType } = parseAccessType(cleanStr(row[40]), cleanStr(row[41]));
    const subs = cleanStr(row[42]).split(/\n|\//).map((s) => s.trim()).filter(Boolean);
    addService('higiene', offered, accessType, {
      subServices: subs,
      scheduleRaw: cleanStr(row[43]),
      appointmentRaw: cleanStr(row[44]),
      appointmentNotes: cleanStr(row[45]),
      womenRaw: cleanStr(row[46]),
      womenScheduleRaw: cleanStr(row[47]),
      petRaw: cleanStr(row[48]),
      petScheduleRaw: cleanStr(row[104]),
      notes: cleanStr(row[49]),
    });
  }

  {
    const { offered, accessType } = parseAccessType(cleanStr(row[50]), cleanStr(row[51]));
    const subs = cleanStr(row[52]).split(/\n|\//).map((s) => s.trim()).filter(Boolean);
    addService('insercion_laboral', offered, accessType, {
      subServices: subs,
      scheduleRaw: cleanStr(row[55]),
      appointmentRaw: cleanStr(row[56]),
      appointmentNotes: [cleanStr(row[54]), cleanStr(row[57])].filter(Boolean).join(' · '),
      womenRaw: cleanStr(row[58]),
      womenScheduleRaw: cleanStr(row[59]),
      petRaw: cleanStr(row[60]),
      petScheduleRaw: cleanStr(row[105]),
      notes: [cleanStr(row[53]), cleanStr(row[61])].filter(Boolean).join(' · '),
    });
  }

  {
    const { offered, accessType } = parseAccessType(cleanStr(row[62]), cleanStr(row[63]));
    const subs = cleanStr(row[64]).split(/\n|\//).map((s) => s.trim()).filter(Boolean);
    addService('consigna', offered, accessType, {
      subServices: subs,
      scheduleRaw: cleanStr(row[65]),
      appointmentRaw: cleanStr(row[66]),
      appointmentNotes: cleanStr(row[67]),
      petRaw: cleanStr(row[68]),
      petScheduleRaw: cleanStr(row[106]),
      notes: cleanStr(row[69]),
    });
  }

  {
    const { offered, accessType } = parseAccessType(cleanStr(row[70]), cleanStr(row[71]));
    const subs = cleanStr(row[72]).split(/\n|\//).map((s) => s.trim()).filter(Boolean);
    addService('asesoramiento', offered, accessType, {
      subServices: subs,
      scheduleRaw: cleanStr(row[73]),
      appointmentRaw: cleanStr(row[74]),
      appointmentNotes: cleanStr(row[75]),
      womenRaw: cleanStr(row[76]),
      womenScheduleRaw: cleanStr(row[77]),
      petRaw: cleanStr(row[78]),
      petScheduleRaw: cleanStr(row[107]),
      notes: cleanStr(row[79]),
    });
  }

  {
    const { offered, accessType } = parseAccessType(cleanStr(row[80]), cleanStr(row[81]));
    const subs = cleanStr(row[85]) && cleanStr(row[85]).toLowerCase() !== 'no' ? [cleanStr(row[85])] : [];
    addService('drogodependencias', offered, accessType, {
      subServices: subs,
      scheduleRaw: cleanStr(row[82]),
      appointmentRaw: cleanStr(row[83]),
      appointmentNotes: cleanStr(row[84]),
      womenRaw: cleanStr(row[86]),
      womenScheduleRaw: cleanStr(row[87]),
      petRaw: cleanStr(row[88]),
      petScheduleRaw: cleanStr(row[108]),
      notes: cleanStr(row[89]),
    });
  }

  {
    const rawOther = cleanStr(row[90]);
    if (rawOther && rawOther.toLowerCase() !== 'no') {
      const refVal = cleanStr(row[92]).toLowerCase();
      const accessType: AccessType = refVal === 'sí' || refVal === 'si' ? 'referral_required' : 'direct_access';
      addService('otros', true, accessType, {
        subServices: [rawOther.slice(0, 80)],
        scheduleRaw: cleanStr(row[91]),
        appointmentRaw: cleanStr(row[93]),
        appointmentNotes: cleanStr(row[94]),
        womenRaw: cleanStr(row[95]),
        womenScheduleRaw: cleanStr(row[96]),
        petRaw: cleanStr(row[97]),
        petScheduleRaw: cleanStr(row[117]),
        notes: [rawOther, cleanStr(row[98])].filter(Boolean).join(' · '),
      });
    }
  }

  {
    const { offered, accessType } = parseAccessType(cleanStr(row[109]), cleanStr(row[116]));
    if (offered) {
      const locations: ServiceLocation[] = [];
      const extraPoints: Array<[number, number, number, number, number]> = [
        [110, 111, 112, 118, 119],
        [120, 121, 122, 126, 127],
        [128, 129, 130, 134, 135],
        [136, 137, 138, 142, 143],
        [144, 145, 146, 150, 151],
        [152, 153, 154, 158, 159],
      ];
      for (const [addrIdx, trIdx, coordIdx, schIdx, altIdx] of extraPoints) {
        const addr = cleanStr(row[addrIdx]);
        if (!addr) continue;
        const { lat, lng } = parseCoordinates(cleanStr(row[coordIdx]));
        locations.push({
          address: addr,
          latitude: lat,
          longitude: lng,
          district: resolveDistrict(lat, lng, undefined, addr),
          publicTransport: cleanStr(row[trIdx]) || undefined,
          schedule: parseFreeTextSchedule(cleanStr(row[schIdx])),
          notes: cleanStr(row[altIdx]) || undefined,
        });
      }

      addService('atencion_sanitaria', true, accessType, {
        scheduleRaw: cleanStr(row[118]),
        appointmentRaw: cleanStr(row[161]),
        healthCardRaw: cleanStr(row[160]),
        notes: cleanStr(row[119]),
        locations,
      });
    }
  }

  return services;
}

export class ImportLegacyExcelUseCase {
  constructor(
    private readonly spreadsheetReader: SpreadsheetReaderPort,
    private readonly centerRepo: CenterRepository,
    private readonly revisionRepo: RevisionRepository,
    private readonly snapshotRepo: SnapshotRepository
  ) {}

  execute(excelPath: string): ExcelImportSummary {
    const rows = this.spreadsheetReader.readRows(excelPath);
    const dataRows = rows.slice(1).filter((r) => r.some((cell) => cleanStr(cell) !== ''));

    let skippedTestRows = 0;
    const byName = new Map<string, string[]>();

    for (const row of dataRows) {
      const name = cleanStr(row[2]) || cleanStr(row[169]);
      const address = cleanStr(row[3]);
      const notes = `${cleanStr(row[21])} ${cleanStr(row[98])}`;
      if (isGarbageOrTestRow(name, address, notes)) {
        skippedTestRows++;
        continue;
      }
      const key = name.toLowerCase();
      const existing = byName.get(key);
      const nonEmptyCount = row.filter((c) => cleanStr(c) !== '').length;
      const existingCount = existing ? existing.filter((c) => cleanStr(c) !== '').length : -1;
      if (!existing || nonEmptyCount >= existingCount) {
        byName.set(key, row);
      }
    }

    const usedIds = new Set<string>();
    const now = new Date().toISOString();
    let publishedCenters = 0;
    let pendingRevisions = 0;
    let pendingSamplesCreated = 0;

    for (const row of byName.values()) {
      const name = cleanStr(row[2]) || cleanStr(row[169]);
      let id = slugifyId(name);
      let suffix = 2;
      while (usedIds.has(id)) {
        id = `${slugifyId(name)}-${suffix++}`;
      }
      usedIds.add(id);

      const address = cleanStr(row[3]) || 'Barcelona';
      const postalCode = cleanStr(row[7]) || undefined;
      const { lat, lng } = parseCoordinates(cleanStr(row[6]));
      const district = resolveDistrict(lat, lng, postalCode, address);
      const socialBlock = detectSocialBlock(cleanStr(row[100]), name);
      const services = extractServicesFromRow(row, id);
      const hasDirect = services.some((s) => s.accessType === 'direct_access') || socialBlock !== 'none';

      const center: Center = {
        id,
        name,
        address,
        postalCode,
        city: 'Barcelona',
        latitude: lat,
        longitude: lng,
        district,
        publicTransport: cleanStr(row[4]) || undefined,
        googleMapsUrl: cleanStr(row[162]) || undefined,
        socialServicesBlock: socialBlock,
        status: hasDirect ? 'active' : 'inactive',
        lastReviewedAt: now,
        services,
      };

      const internal: CenterInternalData = {
        callerName: cleanStr(row[1]) || undefined,
        contactName: cleanStr(row[9]) || undefined,
        contactEmail: cleanStr(row[10]) || undefined,
        internalNotes: cleanStr(row[11]) || undefined,
        sourceSubmissionId: cleanStr(row[170]) || undefined,
      };

      const token = deterministicToken(`${id}-${cleanStr(row[170]) || name}`);

      if (hasDirect && center.latitude !== null && center.longitude !== null) {
        this.centerRepo.save({
          id: center.id,
          status: 'active',
          district: center.district,
          socialServicesBlock: center.socialServicesBlock,
          published: center,
          internal,
          externalEditToken: token,
          lastReviewedAt: now,
          createdAt: now,
          updatedAt: now,
        });

        if (this.snapshotRepo.listByCenterId(center.id).length === 0) {
          this.snapshotRepo.createNextVersion({
            id: `snap-init-${center.id}`,
            centerId: center.id,
            published: center,
            source: 'excel_import',
            diffSummary: [],
            publishedBy: 'Importador Excel',
            publishedAt: now,
          });
        }
        publishedCenters++;

        if (pendingSamplesCreated < 3 && center.services.length > 0) {
          const proposed: Center = JSON.parse(JSON.stringify(center));
          if (pendingSamplesCreated === 0) {
            proposed.address = `${proposed.address} (entrada lateral)`;
            proposed.services[0].schedule = {
              is24h: false,
              slots: [{ day: 'mon', open: '09:00', close: '14:00' }],
              exceptionsNote: 'Horario actualizado tras llamada de verificación',
            };
          } else if (pendingSamplesCreated === 1) {
            proposed.services[0].petPolicy = 'wait_outside';
            proposed.services[0].schedule = {
              ...proposed.services[0].schedule,
              exceptionsNote: 'Pendiente confirmar horario de agosto',
              needsScheduleReview: true,
            };
          } else {
            proposed.publicTransport = `${proposed.publicTransport || 'Metro'} · Acceso adaptado`;
          }
          const diff = computeCenterDiff(center, proposed);
          this.revisionRepo.create({
            id: `rev-sample-${pendingSamplesCreated + 1}`,
            centerId: center.id,
            status: 'pending_review',
            source: pendingSamplesCreated === 1 ? 'external_form' : 'internal',
            payload: { center: proposed, internal },
            diffs: diff.diffs,
            diffScore: diff.diffScore,
            isNewCenter: false,
            reviewNote: 'Pendiente de validar en Backoffice',
            createdBy: pendingSamplesCreated === 1 ? center.name : 'Equipo Arrels',
            createdAt: new Date(Date.now() - (3 - pendingSamplesCreated) * 3600_000).toISOString(),
          });
          pendingRevisions++;
          pendingSamplesCreated++;
        }
      } else {
        this.centerRepo.save({
          id: center.id,
          status: hasDirect ? 'draft_only' : 'inactive',
          district: center.district,
          socialServicesBlock: center.socialServicesBlock,
          published: hasDirect ? null : center,
          internal,
          externalEditToken: token,
          lastReviewedAt: null,
          createdAt: now,
          updatedAt: now,
        });

        if (hasDirect) {
          const diff = computeCenterDiff(null, center);
          this.revisionRepo.create({
            id: `rev-import-${center.id}`,
            centerId: center.id,
            status: 'pending_review',
            source: 'excel_import',
            payload: { center, internal },
            diffs: diff.diffs,
            diffScore: diff.diffScore,
            isNewCenter: true,
            reviewNote: 'Importado del Excel sin coordenadas completas; requiere revisión',
            createdBy: 'Importador Excel',
            createdAt: now,
          });
          pendingRevisions++;
        }
      }
    }

    return {
      totalRows: dataRows.length,
      skippedTestRows,
      deduplicatedCenters: byName.size,
      publishedCenters,
      pendingRevisions,
    };
  }
}
