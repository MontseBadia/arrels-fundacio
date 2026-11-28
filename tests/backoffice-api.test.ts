import type Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GET as meGet } from '@/app/api/backoffice/auth/me/route';
import { POST as loginPost } from '@/app/api/backoffice/auth/login/route';
import { POST as logoutPost } from '@/app/api/backoffice/auth/logout/route';
import { GET as centerHistoryGet } from '@/app/api/backoffice/centers/[id]/history/route';
import { GET as centerDetailGet } from '@/app/api/backoffice/centers/[id]/route';
import { PATCH as centerStatusPatch } from '@/app/api/backoffice/centers/[id]/status/route';
import { POST as centerTokenPost } from '@/app/api/backoffice/centers/[id]/token/route';
import { GET as centersGet, POST as centersPost } from '@/app/api/backoffice/centers/route';
import { POST as revisionApprovePost } from '@/app/api/backoffice/revisions/[id]/approve/route';
import { POST as revisionRejectPost } from '@/app/api/backoffice/revisions/[id]/reject/route';
import { GET as revisionDetailGet, PATCH as revisionPatch } from '@/app/api/backoffice/revisions/[id]/route';
import { GET as revisionsGet, POST as revisionsPost } from '@/app/api/backoffice/revisions/route';
import { GET as externalFormGet, POST as externalFormPost } from '@/app/api/external/form/[token]/route';
import { POST as externalNewPost } from '@/app/api/external/form/new/route';
import type { Center } from '@/backend/catalog/domain/types';
import { setBackofficeTestDb } from '@/backend/infrastructure/backoffice-container';
import { SqliteCenterRepository } from '@/backend/infrastructure/persistence/sqlite/SqliteCenterRepository';
import { createIsolatedMemoryDb } from '@/backend/infrastructure/persistence/sqlite/SqliteConnection';
import { SqliteSnapshotRepository } from '@/backend/infrastructure/persistence/sqlite/SqliteSnapshotRepository';

function extractCookieHeader(res: Response): string {
  const setCookie = res.headers.get('set-cookie');
  if (!setCookie) throw new Error('Missing Set-Cookie header');
  const match = setCookie.match(/arrels_session=([^;]+)/);
  if (!match) throw new Error(`Missing arrels_session in Set-Cookie: ${setCookie}`);
  return `arrels_session=${match[1]}`;
}

function buildSampleCenter(overrides: Partial<Center> = {}): Center {
  return {
    id: 'ctr-raval-1',
    name: 'Casal Obert Raval',
    address: 'Carrer de la Riereta 24',
    postalCode: '08001',
    city: 'Barcelona',
    latitude: 41.3778,
    longitude: 2.1686,
    district: 'ciutat-vella',
    publicTransport: 'Metro L2/L3 Paral·lel',
    publicPhone: '930112233',
    publicEmail: 'info@casalraval.org',
    socialServicesBlock: 'none',
    status: 'active',
    lastReviewedAt: '2026-10-01T10:00:00.000Z',
    services: [
      {
        id: 'srv-alimentacion',
        category: 'alimentacion',
        subServices: ['Esmorzar', 'Dinar'],
        accessType: 'direct_access',
        status: 'active',
        schedule: {
          is24h: false,
          slots: [{ day: 'mon', open: '09:00', close: '14:00' }],
        },
        appointmentPolicy: 'none',
        womenPolicy: 'none',
        petPolicy: 'wait_outside',
      },
      {
        id: 'srv-higiene',
        category: 'higiene',
        subServices: ['Dutxes'],
        accessType: 'direct_access',
        status: 'active',
        schedule: {
          is24h: false,
          slots: [{ day: 'tue', open: '10:00', close: '13:00' }],
        },
        appointmentPolicy: 'none',
        womenPolicy: 'separate_space_or_hours',
        petPolicy: 'not_allowed',
      },
    ],
    ...overrides,
  };
}

describe('T2 · Backoffice API, Auth, Formulario Externo, Cola por Diff e Histórico', () => {
  let db: Database.Database;
  let centerRepo: SqliteCenterRepository;
  let snapshotRepo: SqliteSnapshotRepository;

  beforeEach(() => {
    db = createIsolatedMemoryDb();
    setBackofficeTestDb(db);
    centerRepo = new SqliteCenterRepository(db);
    snapshotRepo = new SqliteSnapshotRepository(db);
  });

  afterEach(() => {
    setBackofficeTestDb(null);
    db.close();
  });

  async function loginAsAdmin(): Promise<string> {
    const res = await loginPost(
      new Request('http://localhost/api/backoffice/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          email: 'admin@arrelsfundacio.org',
          password: 'arrels2026',
        }),
      })
    );
    expect(res.status).toBe(200);
    return extractCookieHeader(res);
  }

  it('Scenario: Rutas de Backoffice requieren autenticación válida (401 sin cookie o con token manipulado)', async () => {
    const resRevisions = await revisionsGet(
      new Request('http://localhost/api/backoffice/revisions')
    );
    expect(resRevisions.status).toBe(401);

    const resCenters = await centersGet(
      new Request('http://localhost/api/backoffice/centers')
    );
    expect(resCenters.status).toBe(401);

    const resMe = await meGet(new Request('http://localhost/api/backoffice/auth/me'));
    expect(resMe.status).toBe(401);

    const resApprove = await revisionApprovePost(
      new Request('http://localhost/api/backoffice/revisions/rev-1/approve', { method: 'POST' }),
      { params: Promise.resolve({ id: 'rev-1' }) }
    );
    expect(resApprove.status).toBe(401);

    const resTampered = await revisionsGet(
      new Request('http://localhost/api/backoffice/revisions', {
        headers: { cookie: 'arrels_session=tampered.signature' },
      })
    );
    expect(resTampered.status).toBe(401);

    // Credenciales incorrectas -> 401
    const badLogin = await loginPost(
      new Request('http://localhost/api/backoffice/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          email: 'admin@arrelsfundacio.org',
          password: 'wrong-password',
        }),
      })
    );
    expect(badLogin.status).toBe(401);

    // Login válido + /auth/me + logout
    const cookie = await loginAsAdmin();
    const meRes = await meGet(
      new Request('http://localhost/api/backoffice/auth/me', {
        headers: { cookie },
      })
    );
    expect(meRes.status).toBe(200);
    const meJson = await meRes.json();
    expect(meJson.user.email).toBe('admin@arrelsfundacio.org');
    expect(meJson.user.passwordHash).toBeUndefined();

    const logoutRes = await logoutPost(
      new Request('http://localhost/api/backoffice/auth/logout', { method: 'POST' })
    );
    expect(logoutRes.status).toBe(200);
    expect(logoutRes.headers.get('set-cookie')).toContain('Max-Age=0');
  });

  it('Scenario: Formulario externo expone solo datos públicos y no sobrescribe lo publicado', async () => {
    const published = buildSampleCenter();
    centerRepo.save({
      id: published.id,
      status: 'active',
      district: published.district,
      socialServicesBlock: 'none',
      published,
      internal: {
        callerName: 'Marta Voluntaria',
        contactName: 'Joan Coordinador',
        contactEmail: 'joan.privado@entidad.org',
        contactPhone: '600999888',
        internalNotes: 'Llamar solo martes por la mañana',
        sourceSubmissionId: 'jotform-999',
      },
      externalEditToken: 'tok-raval-secret-1',
      lastReviewedAt: published.lastReviewedAt ?? null,
    });

    // Token inexistente -> 404
    const notFoundRes = await externalFormGet(
      new Request('http://localhost/api/external/form/tok-invalido'),
      { params: Promise.resolve({ token: 'tok-invalido' }) }
    );
    expect(notFoundRes.status).toBe(404);

    // Token válido -> solo datos públicos pre-rellenados, cero campos internos
    const formRes = await externalFormGet(
      new Request('http://localhost/api/external/form/tok-raval-secret-1'),
      { params: Promise.resolve({ token: 'tok-raval-secret-1' }) }
    );
    expect(formRes.status).toBe(200);
    const formJson = await formRes.json();
    const serialized = JSON.stringify(formJson);
    expect(formJson.center.name).toBe('Casal Obert Raval');
    expect(serialized).not.toContain('Marta Voluntaria');
    expect(serialized).not.toContain('Joan Coordinador');
    expect(serialized).not.toContain('joan.privado@entidad.org');
    expect(serialized).not.toContain('600999888');
    expect(serialized).not.toContain('Llamar solo martes');
    expect(serialized).not.toContain('tok-raval-secret-1');
    expect(serialized).not.toContain('internal');

    // Envío de propuesta externa (sin id en body para verificar que fuerza centerId del token)
    const proposedWithoutId = {
      name: 'Casal Obert Raval',
      address: 'Carrer de la Riereta 24 Bis',
      city: 'Barcelona',
      latitude: 41.3778,
      longitude: 2.1686,
      district: 'ciutat-vella',
      publicPhone: '930112299',
      socialServicesBlock: 'none',
      status: 'active',
      services: [
        {
          id: 'srv-alimentacion',
          category: 'alimentacion',
          subServices: ['Esmorzar', 'Dinar', 'Sopar'],
          accessType: 'direct_access',
          status: 'active',
          schedule: {
            is24h: false,
            slots: [{ day: 'mon', open: '08:30', close: '15:00' }],
          },
          appointmentPolicy: 'none',
          womenPolicy: 'none',
          petPolicy: 'wait_outside',
        },
      ],
    };

    const submitRes = await externalFormPost(
      new Request('http://localhost/api/external/form/tok-raval-secret-1', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          center: proposedWithoutId,
          reviewNote: 'Ampliamos horario de desayuno y cena',
        }),
      }),
      { params: Promise.resolve({ token: 'tok-raval-secret-1' }) }
    );
    expect(submitRes.status).toBe(201);
    const submitJson = await submitRes.json();
    expect(submitJson.revision.status).toBe('pending_review');
    expect(submitJson.revision.source).toBe('external_form');
    expect(submitJson.revision.centerId).toBe('ctr-raval-1');
    expect(submitJson.revision.diffScore).toBeGreaterThan(0);

    // La versión publicada del centro permanece intacta
    const currentCenter = centerRepo.findById('ctr-raval-1');
    expect(currentCenter?.published?.address).toBe('Carrer de la Riereta 24');
    expect(currentCenter?.published?.publicPhone).toBe('930112233');
    expect(currentCenter?.published?.services).toHaveLength(2);

    // Alta nueva desde formulario externo (/api/external/form/new)
    const newProposalRes = await externalNewPost(
      new Request('http://localhost/api/external/form/new', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          center: {
            name: 'Nou Espai Sant Martí',
            address: 'Carrer de Bilbao 42',
            latitude: 41.4045,
            longitude: 2.2011,
            services: [
              {
                category: 'descansar',
                accessType: 'direct_access',
                status: 'active',
                schedule: { is24h: false, slots: [] },
              },
            ],
          },
          internal: {
            contactName: 'Clara Entidad',
            contactEmail: 'clara@nouespai.org',
          },
        }),
      })
    );
    expect(newProposalRes.status).toBe(201);
    const newProposalJson = await newProposalRes.json();
    expect(newProposalJson.revision.centerId).toBeNull();
    expect(newProposalJson.revision.isNewCenter).toBe(true);
    expect(newProposalJson.revision.status).toBe('pending_review');
    expect(newProposalJson.revision.source).toBe('external_form');
    expect(newProposalJson.revision.diffScore).toBe(115); // 100 + 15 * 1 servicio
  });

  it('Scenario: Bandeja de pendientes de revisión ordenada al inicio por mayor diff', async () => {
    const base = buildSampleCenter();
    centerRepo.save({
      id: base.id,
      status: 'active',
      district: base.district,
      socialServicesBlock: 'none',
      published: base,
      internal: {},
      externalEditToken: 'tok-sort-test',
      lastReviewedAt: base.lastReviewedAt ?? null,
    });

    // 1) Diff pequeño: solo cambio de teléfono (+8)
    await externalFormPost(
      new Request('http://localhost/api/external/form/tok-sort-test', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          center: { ...base, publicPhone: '939999999' },
        }),
      }),
      { params: Promise.resolve({ token: 'tok-sort-test' }) }
    );

    // 2) Diff medio: cambio de dirección (+15) y horario (+12) = 27
    await externalFormPost(
      new Request('http://localhost/api/external/form/tok-sort-test', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          center: {
            ...base,
            address: 'Carrer Nou 99',
            services: [
              {
                ...base.services[0],
                schedule: { is24h: true, slots: [] },
              },
              base.services[1],
            ],
          },
        }),
      }),
      { params: Promise.resolve({ token: 'tok-sort-test' }) }
    );

    // 3) Alta nueva externa: 100 + 15 * 1 = 115
    await externalNewPost(
      new Request('http://localhost/api/external/form/new', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          center: {
            name: 'Centre Nou Alta',
            address: 'Gran Via 500',
            district: 'eixample',
            services: [
              {
                category: 'consigna',
                accessType: 'direct_access',
                status: 'active',
                schedule: { is24h: false, slots: [] },
              },
            ],
          },
        }),
      })
    );

    const cookie = await loginAsAdmin();
    const listRes = await revisionsGet(
      new Request('http://localhost/api/backoffice/revisions?status=pending_review', {
        headers: { cookie },
      })
    );
    expect(listRes.status).toBe(200);
    const { revisions } = (await listRes.json()) as {
      revisions: Array<{ diffScore: number; isNewCenter: boolean }>;
    };

    expect(revisions).toHaveLength(3);
    expect(revisions[0].diffScore).toBe(115);
    expect(revisions[1].diffScore).toBe(27);
    expect(revisions[2].diffScore).toBe(8);
    for (let i = 1; i < revisions.length; i++) {
      expect(revisions[i - 1].diffScore).toBeGreaterThanOrEqual(revisions[i].diffScore);
    }
  });

  it('Scenario: Validación y publicación genera snapshot histórico inmutable', async () => {
    const base = buildSampleCenter();
    centerRepo.save({
      id: base.id,
      status: 'active',
      district: base.district,
      socialServicesBlock: 'none',
      published: base,
      internal: { callerName: 'Equipo Inicial' },
      externalEditToken: 'tok-approve-1',
      lastReviewedAt: '2026-10-01T10:00:00.000Z',
    });
    snapshotRepo.createNextVersion({
      centerId: base.id,
      published: base,
      source: 'excel_import',
      diffSummary: [],
      publishedBy: 'Importador Excel',
      publishedAt: '2026-10-01T10:00:00.000Z',
    });

    const submitRes = await externalFormPost(
      new Request('http://localhost/api/external/form/tok-approve-1', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          center: { ...base, address: 'Carrer de la Riereta 30' },
        }),
      }),
      { params: Promise.resolve({ token: 'tok-approve-1' }) }
    );
    const { revision } = await submitRes.json();

    const cookie = await loginAsAdmin();

    // Consultar detalle comparativo antes de aprobar
    const detailRes = await revisionDetailGet(
      new Request(`http://localhost/api/backoffice/revisions/${revision.id}`, {
        headers: { cookie },
      }),
      { params: Promise.resolve({ id: revision.id }) }
    );
    expect(detailRes.status).toBe(200);
    const detailJson = await detailRes.json();
    expect(detailJson.publishedCenter.address).toBe('Carrer de la Riereta 24');
    expect(detailJson.revision.payload.center.address).toBe('Carrer de la Riereta 30');

    // Revisor de Arrels ajusta la dirección antes de publicar
    const editRes = await revisionPatch(
      new Request(`http://localhost/api/backoffice/revisions/${revision.id}`, {
        method: 'PATCH',
        headers: { cookie, 'content-type': 'application/json' },
        body: JSON.stringify({
          center: { ...base, address: 'Carrer de la Riereta 30 (baixos)' },
        }),
      }),
      { params: Promise.resolve({ id: revision.id }) }
    );
    expect(editRes.status).toBe(200);

    // Aprobar y publicar
    const approveRes = await revisionApprovePost(
      new Request(`http://localhost/api/backoffice/revisions/${revision.id}/approve`, {
        method: 'POST',
        headers: { cookie },
      }),
      { params: Promise.resolve({ id: revision.id }) }
    );
    expect(approveRes.status).toBe(200);
    const approveJson = await approveRes.json();
    expect(approveJson.revision.status).toBe('approved');
    expect(approveJson.center.published.address).toBe('Carrer de la Riereta 30 (baixos)');
    expect(approveJson.center.lastReviewedAt).not.toBe('2026-10-01T10:00:00.000Z');
    expect(approveJson.snapshot.versionNumber).toBe(2);
    expect(approveJson.snapshot.source).toBe('external_form');

    // No se puede volver a aprobar ni editar una revisión ya resuelta (422)
    const reApproveRes = await revisionApprovePost(
      new Request(`http://localhost/api/backoffice/revisions/${revision.id}/approve`, {
        method: 'POST',
        headers: { cookie },
      }),
      { params: Promise.resolve({ id: revision.id }) }
    );
    expect(reApproveRes.status).toBe(422);

    // Consultar histórico del centro
    const historyRes = await centerHistoryGet(
      new Request(`http://localhost/api/backoffice/centers/${base.id}/history`, {
        headers: { cookie },
      }),
      { params: Promise.resolve({ id: base.id }) }
    );
    expect(historyRes.status).toBe(200);
    const historyJson = await historyRes.json();
    expect(historyJson.snapshots).toHaveLength(2);
    expect(historyJson.snapshots[0].versionNumber).toBe(2);
    expect(historyJson.snapshots[0].published.address).toBe('Carrer de la Riereta 30 (baixos)');
    expect(historyJson.snapshots[1].versionNumber).toBe(1);
    expect(historyJson.snapshots[1].published.address).toBe('Carrer de la Riereta 24');
  });

  it('CRUD de centros, soft-toggle con snapshot, rotación de token y rechazo de revisiones', async () => {
    const cookie = await loginAsAdmin();

    // Crear centro publicado directamente desde Backoffice
    const createRes = await centersPost(
      new Request('http://localhost/api/backoffice/centers', {
        method: 'POST',
        headers: { cookie, 'content-type': 'application/json' },
        body: JSON.stringify({
          mode: 'publish',
          center: {
            name: 'Centre Dia Gràcia',
            address: 'Travessera de Dalt 10',
            latitude: 41.4071,
            longitude: 2.158,
            services: [
              {
                id: 'srv-gracia-1',
                category: 'descansar',
                accessType: 'direct_access',
                status: 'active',
                schedule: { is24h: false, slots: [] },
              },
            ],
          },
          internal: {
            callerName: 'Laura Arrels',
            internalNotes: 'Confirmado por teléfono',
          },
        }),
      })
    );
    expect(createRes.status).toBe(201);
    const created = await createRes.json();
    const centerId = created.center.id as string;
    expect(created.center.district).toBe('gracia');
    expect(created.snapshot.versionNumber).toBe(1);
    const originalToken = created.center.externalEditToken as string;
    expect(originalToken).toBeTruthy();

    // Listar y filtrar centros
    const listRes = await centersGet(
      new Request('http://localhost/api/backoffice/centers?district=gracia&search=Gr%C3%A0cia', {
        headers: { cookie },
      })
    );
    expect(listRes.status).toBe(200);
    const listJson = await listRes.json();
    expect(listJson.total).toBe(1);
    expect(listJson.centers[0].id).toBe(centerId);

    // Detalle de centro
    const detailRes = await centerDetailGet(
      new Request(`http://localhost/api/backoffice/centers/${centerId}`, {
        headers: { cookie },
      }),
      { params: Promise.resolve({ id: centerId }) }
    );
    expect(detailRes.status).toBe(200);
    const detailJson = await detailRes.json();
    expect(detailJson.center.internal.callerName).toBe('Laura Arrels');

    // Soft-toggle de un servicio -> genera snapshot v2
    const toggleRes = await centerStatusPatch(
      new Request(`http://localhost/api/backoffice/centers/${centerId}/status`, {
        method: 'PATCH',
        headers: { cookie, 'content-type': 'application/json' },
        body: JSON.stringify({
          serviceId: 'srv-gracia-1',
          serviceStatus: 'inactive',
        }),
      }),
      { params: Promise.resolve({ id: centerId }) }
    );
    expect(toggleRes.status).toBe(200);
    const toggleJson = await toggleRes.json();
    expect(toggleJson.center.published.services[0].status).toBe('inactive');
    expect(toggleJson.snapshot.versionNumber).toBe(2);

    // Rotar token externo -> el antiguo devuelve 404 y el nuevo 200
    const rotateRes = await centerTokenPost(
      new Request(`http://localhost/api/backoffice/centers/${centerId}/token`, {
        method: 'POST',
        headers: { cookie },
      }),
      { params: Promise.resolve({ id: centerId }) }
    );
    expect(rotateRes.status).toBe(200);
    const { externalEditToken: newToken } = await rotateRes.json();
    expect(newToken).not.toBe(originalToken);

    const oldTokenRes = await externalFormGet(
      new Request(`http://localhost/api/external/form/${originalToken}`),
      { params: Promise.resolve({ token: originalToken }) }
    );
    expect(oldTokenRes.status).toBe(404);

    const newTokenRes = await externalFormGet(
      new Request(`http://localhost/api/external/form/${newToken}`),
      { params: Promise.resolve({ token: newToken }) }
    );
    expect(newTokenRes.status).toBe(200);

    // Guardar revisión interna y rechazarla sin alterar ficha publicada
    const saveRevRes = await revisionsPost(
      new Request('http://localhost/api/backoffice/revisions', {
        method: 'POST',
        headers: { cookie, 'content-type': 'application/json' },
        body: JSON.stringify({
          centerId,
          status: 'pending_review',
          center: {
            ...created.center.published,
            name: 'Nombre Erróneo Temporal',
          },
        }),
      })
    );
    expect(saveRevRes.status).toBe(201);
    const { revision: savedRev } = await saveRevRes.json();

    const rejectRes = await revisionRejectPost(
      new Request(`http://localhost/api/backoffice/revisions/${savedRev.id}/reject`, {
        method: 'POST',
        headers: { cookie, 'content-type': 'application/json' },
        body: JSON.stringify({ reviewNote: 'Dato duplicado no confirmado' }),
      }),
      { params: Promise.resolve({ id: savedRev.id }) }
    );
    expect(rejectRes.status).toBe(200);
    const rejectedJson = await rejectRes.json();
    expect(rejectedJson.revision.status).toBe('rejected');
    expect(rejectedJson.revision.reviewNote).toBe('Dato duplicado no confirmado');

    const afterReject = centerRepo.findById(centerId);
    expect(afterReject?.published?.name).toBe('Centre Dia Gràcia');
  });
});
