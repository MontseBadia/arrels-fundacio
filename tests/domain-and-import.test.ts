import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ImportLegacyExcelUseCase } from '@/backend/catalog/application/import/ImportLegacyExcelUseCase';
import { toPublicCenter } from '@/backend/catalog/domain/entities/CenterAggregate';
import {
  computeCenterDiff,
  sortPendingRevisions,
} from '@/backend/catalog/domain/services/CenterDiffService';
import type { Center, Revision } from '@/backend/catalog/domain/types';
import { XlsxSpreadsheetReader } from '@/backend/infrastructure/excel/XlsxSpreadsheetReader';
import { SqliteCenterRepository } from '@/backend/infrastructure/persistence/sqlite/SqliteCenterRepository';
import { createIsolatedMemoryDb } from '@/backend/infrastructure/persistence/sqlite/SqliteConnection';
import { SqliteRevisionRepository } from '@/backend/infrastructure/persistence/sqlite/SqliteRevisionRepository';
import { SqliteSnapshotRepository } from '@/backend/infrastructure/persistence/sqlite/SqliteSnapshotRepository';
import {
  BARCELONA_DISTRICTS,
  resolveDistrict,
} from '@/backend/shared/domain/value-objects/District';
import {
  isServiceOpenAt,
  parseFreeTextSchedule,
} from '@/backend/shared/domain/value-objects/Schedule';

const REAL_EXCEL_PATH = path.resolve(process.cwd(), 'docs', 'local', 'BDD Recursos - Guia de carrer.xlsx');

describe('T1 · Arquitectura Hexagonal + DDD, horarios, diff e importación Excel', () => {
  it('CenterAggregate.toPublicProjection excluye servicios de derivación obligatoria y campos internos', () => {
    const center: Center = {
      id: 'ctr-demo',
      name: 'Centro Demo Raval',
      address: 'Carrer Riereta 24',
      city: 'Barcelona',
      latitude: 41.3778,
      longitude: 2.1686,
      district: 'ciutat-vella',
      publicTransport: 'Metro L2/L3 Paral·lel',
      socialServicesBlock: 'none',
      status: 'active',
      services: [
        {
          id: 'srv-direct',
          category: 'higiene',
          subServices: ['Dutxes'],
          accessType: 'direct_access',
          status: 'active',
          schedule: { is24h: false, slots: [{ day: 'mon', open: '09:00', close: '13:00' }] },
          appointmentPolicy: 'none',
          womenPolicy: 'separate_space_or_hours',
          petPolicy: 'wait_outside',
        },
        {
          id: 'srv-referral',
          category: 'dormir',
          subServices: ['Alberg'],
          accessType: 'referral_required',
          status: 'active',
          schedule: { is24h: true, slots: [] },
          appointmentPolicy: 'phone_or_web',
          womenPolicy: 'none',
          petPolicy: 'not_allowed',
        },
      ],
    };

    const pub = toPublicCenter(center);
    expect(pub).not.toBeNull();
    expect(pub?.services).toHaveLength(1);
    expect(pub?.services[0].id).toBe('srv-direct');
    expect(JSON.stringify(pub)).not.toContain('referral_required');
  });

  it('evalúa Abierto ahora con horarios 24h y franjas que cruzan medianoche en Europe/Madrid', () => {
    const overnight = {
      is24h: false,
      slots: [{ day: 'mon' as const, open: '20:00', close: '08:00' }],
    };
    const always = { is24h: true, slots: [] };

    const monNight = new Date('2026-11-30T21:30:00Z');
    const tueEarly = new Date('2026-12-01T06:15:00Z');
    const tueNoon = new Date('2026-12-01T11:00:00Z');

    expect(isServiceOpenAt(overnight, monNight)).toBe(true);
    expect(isServiceOpenAt(always, monNight)).toBe(true);
    expect(isServiceOpenAt(overnight, tueEarly)).toBe(true);
    expect(isServiceOpenAt(overnight, tueNoon)).toBe(false);

    const parsed = parseFreeTextSchedule('De dilluns a divendres de 9:00 a 14:00');
    expect(parsed.slots).toHaveLength(5);
    expect(parsed.slots[0]).toEqual({ day: 'mon', open: '09:00', close: '14:00' });
  });

  it('CenterDiffService ordena primero los cambios mayores', () => {
    const base: Center = {
      id: 'ctr-1',
      name: 'Comedor Social',
      address: 'C/ Exemple 1',
      city: 'Barcelona',
      latitude: 41.38,
      longitude: 2.17,
      district: 'ciutat-vella',
      publicPhone: '930000001',
      socialServicesBlock: 'none',
      status: 'active',
      services: [
        {
          id: 's1',
          category: 'alimentacion',
          subServices: ['Dinar'],
          accessType: 'direct_access',
          status: 'active',
          schedule: { is24h: false, slots: [] },
          appointmentPolicy: 'none',
          womenPolicy: 'none',
          petPolicy: 'not_allowed',
        },
      ],
    };

    const smallChange: Center = { ...base, publicPhone: '930000002' };
    const largeChange: Center = {
      ...base,
      address: 'C/ Nova 99',
      services: [
        ...base.services,
        {
          id: 's2',
          category: 'higiene',
          subServices: ['Dutxes'],
          accessType: 'direct_access',
          status: 'active',
          schedule: { is24h: false, slots: [] },
          appointmentPolicy: 'none',
          womenPolicy: 'none',
          petPolicy: 'not_allowed',
        },
      ],
    };

    const smallDiff = computeCenterDiff(base, smallChange);
    const largeDiff = computeCenterDiff(base, largeChange);
    expect(largeDiff.diffScore).toBeGreaterThan(smallDiff.diffScore);

    const r1: Revision = {
      id: 'r-small',
      centerId: 'ctr-1',
      status: 'pending_review',
      source: 'external_form',
      payload: { center: smallChange },
      diffs: smallDiff.diffs,
      diffScore: smallDiff.diffScore,
      isNewCenter: false,
      createdBy: 'ext',
      createdAt: '2026-11-28T10:00:00Z',
    };
    const r2: Revision = {
      id: 'r-large',
      centerId: 'ctr-1',
      status: 'pending_review',
      source: 'external_form',
      payload: { center: largeChange },
      diffs: largeDiff.diffs,
      diffScore: largeDiff.diffScore,
      isNewCenter: false,
      createdBy: 'ext',
      createdAt: '2026-11-28T11:00:00Z',
    };

    expect([r1, r2].sort(sortPendingRevisions)[0].id).toBe('r-large');
  });

  // El Excel real es privado (docs/local/ está en .gitignore): se omite si no está disponible.
  it.skipIf(!existsSync(REAL_EXCEL_PATH))('ImportLegacyExcelUseCase importa el Excel real en SQLite derivando distritos y pendientes', () => {
    const db = createIsolatedMemoryDb();
    const centerRepo = new SqliteCenterRepository(db);
    const revisionRepo = new SqliteRevisionRepository(db);
    const snapshotRepo = new SqliteSnapshotRepository(db);

    const useCase = new ImportLegacyExcelUseCase(
      new XlsxSpreadsheetReader(),
      centerRepo,
      revisionRepo,
      snapshotRepo
    );

    const summary = useCase.execute(REAL_EXCEL_PATH);

    expect(summary.totalRows).toBeGreaterThan(200);
    expect(summary.skippedTestRows).toBeGreaterThan(0);
    expect(summary.publishedCenters).toBeGreaterThan(15);
    expect(summary.pendingRevisions).toBeGreaterThan(0);

    const catalog = centerRepo.getPublicCatalog();
    expect(catalog.centers.length).toBeGreaterThan(15);
    expect(catalog.socialServices.length).toBeGreaterThan(0);

    const validDistrictIds = new Set(BARCELONA_DISTRICTS.map((d) => d.id));
    for (const c of catalog.centers) {
      expect(validDistrictIds.has(c.district)).toBe(true);
      expect(JSON.stringify(c)).not.toContain('callerName');
      expect(JSON.stringify(c)).not.toContain('referral_required');
    }

    const pending = revisionRepo.list('pending_review');
    expect(pending.length).toBeGreaterThan(1);
    for (let i = 1; i < pending.length; i++) {
      expect(pending[i - 1].diffScore).toBeGreaterThanOrEqual(pending[i].diffScore);
    }

    expect(resolveDistrict(41.3778, 2.1686)).toBe('ciutat-vella');
    db.close();
  });
});
