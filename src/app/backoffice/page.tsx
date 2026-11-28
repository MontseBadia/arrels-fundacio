'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { BackofficeCenterListItem } from '@/backend/catalog/application/backoffice/ListCentersUseCase';
import type { Revision, RevisionSource, RevisionStatus } from '@/backend/catalog/domain/types';
import { BARCELONA_DISTRICTS, getDistrictName } from '@/backend/shared/domain/value-objects/District';
import { SERVICE_CATEGORIES } from '@/backend/shared/domain/value-objects/Policies';
import { BackofficeHeader, type BackofficeUser } from '@/components/backoffice/BackofficeHeader';
import { CATEGORY_LABELS } from '@/lib/i18n/translations';

const SOURCE_LABELS: Record<RevisionSource, string> = {
  external_form: 'Formulario externo',
  internal: 'Edición interna',
  excel_import: 'Importación Excel',
};

const REVISION_STATUS_LABELS: Record<RevisionStatus, string> = {
  pending_review: 'Pendiente de revisión',
  draft: 'Borrador',
  approved: 'Aprobada',
  rejected: 'Rechazada',
};

export default function BackofficeDashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<BackofficeUser | null>(null);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [activeTab, setActiveTab] = useState<'revisions' | 'centers'>('revisions');

  // Revisiones
  const [revisionStatusFilter, setRevisionStatusFilter] = useState<RevisionStatus>('pending_review');
  const [revisions, setRevisions] = useState<Revision[]>([]);
  const [loadingRevisions, setLoadingRevisions] = useState(false);

  // Centros
  const [centers, setCenters] = useState<BackofficeCenterListItem[]>([]);
  const [loadingCenters, setLoadingCenters] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [districtFilter, setDistrictFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [reviewedAgeFilter, setReviewedAgeFilter] = useState<'all' | 'older_90d' | 'never'>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadRevisions = useCallback(async (status: RevisionStatus) => {
    setLoadingRevisions(true);
    try {
      const res = await fetch(`/api/backoffice/revisions?status=${status}`);
      if (res.status === 401) {
        router.push('/backoffice/login');
        return;
      }
      const data = (await res.json()) as { revisions?: Revision[] };
      setRevisions(data.revisions ?? []);
    } finally {
      setLoadingRevisions(false);
    }
  }, [router]);

  const loadCenters = useCallback(async () => {
    setLoadingCenters(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (districtFilter !== 'all') params.set('district', districtFilter);
      if (categoryFilter !== 'all') params.set('category', categoryFilter);

      const res = await fetch(`/api/backoffice/centers?${params.toString()}`);
      if (res.status === 401) {
        router.push('/backoffice/login');
        return;
      }
      const data = (await res.json()) as { centers?: BackofficeCenterListItem[] };
      setCenters(data.centers ?? []);
    } finally {
      setLoadingCenters(false);
    }
  }, [search, statusFilter, districtFilter, categoryFilter, router]);

  useEffect(() => {
    let active = true;
    async function checkAuth() {
      const res = await fetch('/api/backoffice/auth/me');
      if (res.status === 401) {
        router.push('/backoffice/login');
        return;
      }
      const data = (await res.json()) as { user: BackofficeUser };
      if (!active) return;
      setUser(data.user);
      setLoadingAuth(false);
    }
    void checkAuth();
    return () => {
      active = false;
    };
  }, [router]);

  useEffect(() => {
    if (!loadingAuth) {
      void loadRevisions(revisionStatusFilter);
    }
  }, [loadingAuth, revisionStatusFilter, loadRevisions]);

  useEffect(() => {
    if (!loadingAuth && activeTab === 'centers') {
      void loadCenters();
    }
  }, [loadingAuth, activeTab, loadCenters]);

  const filteredCenters = useMemo(() => {
    if (reviewedAgeFilter === 'all') return centers;
    const cutoff = Date.now() - 90 * 24 * 60 * 60 * 1000;
    return centers.filter((c) => {
      if (reviewedAgeFilter === 'never') return !c.lastReviewedAt;
      return !c.lastReviewedAt || new Date(c.lastReviewedAt).getTime() < cutoff;
    });
  }, [centers, reviewedAgeFilter]);

  async function handleToggleCenterStatus(item: BackofficeCenterListItem) {
    const nextStatus = item.status === 'active' ? 'inactive' : 'active';
    const res = await fetch(`/api/backoffice/centers/${item.id}/status`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      setFeedback(`Centro "${item.name}" actualizado a ${nextStatus === 'active' ? 'Activo' : 'Desactivado'}.`);
      await loadCenters();
    } else {
      const err = (await res.json()) as { error?: string };
      setFeedback(err.error || 'No se pudo cambiar el estado del centro.');
    }
  }

  async function handleCopyOrGenerateExternalLink(item: BackofficeCenterListItem) {
    let token = item.externalEditToken;
    if (!token) {
      const res = await fetch(`/api/backoffice/centers/${item.id}/token`, { method: 'POST' });
      if (!res.ok) return;
      const data = (await res.json()) as { externalEditToken: string };
      token = data.externalEditToken;
      await loadCenters();
    }
    const url = `${window.location.origin}/actualizar/${token}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId(null), 2500);
    } catch {
      setFeedback(`Enlace externo: ${url}`);
    }
  }

  if (loadingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-arrels-soft text-sm text-arrels-muted">
        Verificando sesión de Arrels...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-arrels-surface">
      <BackofficeHeader user={user} activeNav="dashboard" />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-editorial text-3xl font-bold text-arrels-ink">
              Gestión de la Guía de Calle
            </h1>
            <p className="text-sm text-arrels-muted">
              Bandeja de validación priorizada por mayor cambio y catálogo completo de recursos.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/backoffice/centers/new"
              className="rounded-lg bg-arrels-primary px-4 py-2 text-sm font-semibold text-white hover:bg-arrels-hover"
            >
              + Nuevo centro
            </Link>
          </div>
        </div>

        {feedback && (
          <div className="mb-4 flex items-center justify-between rounded-lg border border-arrels-border bg-arrels-soft px-4 py-2.5 text-sm text-arrels-ink">
            <span>{feedback}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-xs font-semibold text-arrels-primary"
            >
              Cerrar
            </button>
          </div>
        )}

        {/* PESTAÑAS */}
        <div className="mb-6 flex border-b border-arrels-line">
          <button
            type="button"
            onClick={() => setActiveTab('revisions')}
            className={`border-b-2 px-5 py-3 text-sm font-semibold transition-colors ${
              activeTab === 'revisions'
                ? 'border-arrels-primary text-arrels-primary'
                : 'border-transparent text-arrels-muted hover:text-arrels-ink'
            }`}
          >
            Pendientes de revisión ({revisions.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('centers')}
            className={`border-b-2 px-5 py-3 text-sm font-semibold transition-colors ${
              activeTab === 'centers'
                ? 'border-arrels-primary text-arrels-primary'
                : 'border-transparent text-arrels-muted hover:text-arrels-ink'
            }`}
          >
            Todos los centros
          </button>
        </div>

        {/* TAB 1: BANDEJA ORDENADA POR MAYOR DIFF */}
        {activeTab === 'revisions' && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-arrels-line bg-white p-4">
              <div className="text-xs text-arrels-muted">
                Ordenación automática: <strong className="text-arrels-ink">mayor diffScore primero</strong> (cambios de mayor impacto y altas nuevas arriba).
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {(['pending_review', 'draft', 'approved', 'rejected'] as RevisionStatus[]).map(
                  (st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setRevisionStatusFilter(st)}
                      className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                        revisionStatusFilter === st
                          ? 'bg-arrels-primary text-white'
                          : 'border border-arrels-line bg-arrels-surface text-arrels-ink hover:bg-arrels-soft'
                      }`}
                    >
                      {REVISION_STATUS_LABELS[st]}
                    </button>
                  )
                )}
              </div>
            </div>

            {loadingRevisions ? (
              <div className="rounded-xl border border-arrels-line bg-white p-8 text-center text-sm text-arrels-muted">
                Cargando cola de revisiones...
              </div>
            ) : revisions.length === 0 ? (
              <div className="rounded-xl border border-dashed border-arrels-border bg-white p-8 text-center text-sm text-arrels-muted">
                No hay revisiones en estado &ldquo;{REVISION_STATUS_LABELS[revisionStatusFilter]}&rdquo;.
              </div>
            ) : (
              <div className="space-y-3">
                {revisions.map((rev) => {
                  const hasScheduleReview = rev.payload.center.services.some(
                    (s) => s.schedule?.needsScheduleReview
                  );
                  return (
                    <article
                      key={rev.id}
                      className="flex flex-col justify-between gap-4 rounded-xl border border-arrels-border bg-white p-5 shadow-sm transition-shadow hover:shadow-md md:flex-row md:items-center"
                    >
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-arrels-primary px-2.5 py-0.5 text-xs font-bold text-white">
                            Diff: {rev.diffScore} pts
                          </span>
                          {rev.isNewCenter && (
                            <span className="rounded-full bg-arrels-info px-2.5 py-0.5 text-xs font-bold text-white">
                              Alta nueva
                            </span>
                          )}
                          <span className="rounded-full border border-arrels-border bg-arrels-soft px-2.5 py-0.5 text-xs font-medium text-arrels-primary">
                            {SOURCE_LABELS[rev.source]}
                          </span>
                          {hasScheduleReview && (
                            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-arrels-warning">
                              Revisar horario
                            </span>
                          )}
                        </div>

                        <div>
                          <h2 className="font-editorial text-lg font-bold text-arrels-ink">
                            {rev.payload.center.name}
                          </h2>
                          <p className="text-xs text-arrels-muted">
                            {getDistrictName(rev.payload.center.district)} ·{' '}
                            {rev.payload.center.address} · Enviado por{' '}
                            <strong className="text-arrels-ink">{rev.createdBy}</strong> (
                            {new Date(rev.createdAt).toLocaleDateString('es-ES')})
                          </p>
                        </div>

                        {rev.diffs.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {rev.diffs.slice(0, 4).map((d, idx) => (
                              <span
                                key={`${d.path}-${idx}`}
                                className="rounded border border-arrels-line bg-arrels-surface px-2 py-0.5 text-[11px] text-arrels-ink"
                              >
                                {d.label}
                              </span>
                            ))}
                            {rev.diffs.length > 4 && (
                              <span className="text-[11px] text-arrels-muted">
                                +{rev.diffs.length - 4} más
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <Link
                          href={`/backoffice/reviews/${rev.id}`}
                          className="rounded-lg bg-arrels-primary px-4 py-2 text-sm font-semibold text-white hover:bg-arrels-hover"
                        >
                          Revisar y comparar →
                        </Link>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* TAB 2: TODOS LOS CENTROS */}
        {activeTab === 'centers' && (
          <section className="space-y-4">
            <div className="grid gap-3 rounded-xl border border-arrels-line bg-white p-4 md:grid-cols-5">
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar nombre, dirección o contacto..."
                className="rounded-md border border-arrels-line px-3 py-2 text-sm text-arrels-ink md:col-span-2"
              />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filtrar por estado"
                className="rounded-md border border-arrels-line bg-white px-2.5 py-2 text-xs text-arrels-ink"
              >
                <option value="all">Todos los estados</option>
                <option value="active">Activos / Publicados</option>
                <option value="inactive">Desactivados</option>
                <option value="draft_only">Solo borrador</option>
              </select>
              <select
                value={districtFilter}
                onChange={(e) => setDistrictFilter(e.target.value)}
                aria-label="Filtrar por distrito"
                className="rounded-md border border-arrels-line bg-white px-2.5 py-2 text-xs text-arrels-ink"
              >
                <option value="all">Todos los distritos</option>
                {BARCELONA_DISTRICTS.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="Filtrar por categoría"
                className="rounded-md border border-arrels-line bg-white px-2.5 py-2 text-xs text-arrels-ink"
              >
                <option value="all">Todas las categorías</option>
                {SERVICE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_LABELS.es[c]}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-arrels-muted">
              <span>Mostrando {filteredCenters.length} recursos</span>
              <div className="flex items-center gap-2">
                <span>Antigüedad de revisión:</span>
                <select
                  value={reviewedAgeFilter}
                  onChange={(e) =>
                    setReviewedAgeFilter(e.target.value as 'all' | 'older_90d' | 'never')
                  }
                  className="rounded border border-arrels-line bg-white px-2 py-1 text-xs text-arrels-ink"
                >
                  <option value="all">Cualquiera</option>
                  <option value="older_90d">Más de 90 días sin revisar</option>
                  <option value="never">Nunca revisado</option>
                </select>
              </div>
            </div>

            {loadingCenters ? (
              <div className="rounded-xl border border-arrels-line bg-white p-8 text-center text-sm text-arrels-muted">
                Cargando catálogo de centros...
              </div>
            ) : filteredCenters.length === 0 ? (
              <div className="rounded-xl border border-dashed border-arrels-border bg-white p-8 text-center text-sm text-arrels-muted">
                No hay centros que coincidan con estos filtros.
              </div>
            ) : (
              <div className="space-y-3">
                {filteredCenters.map((item) => (
                  <article
                    key={item.id}
                    className="flex flex-col justify-between gap-4 rounded-xl border border-arrels-line bg-white p-4 shadow-sm lg:flex-row lg:items-center"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            item.status === 'active'
                              ? 'bg-green-100 text-arrels-success-dark'
                              : item.status === 'inactive'
                                ? 'bg-gray-200 text-gray-700'
                                : 'bg-amber-100 text-arrels-warning'
                          }`}
                        >
                          {item.status === 'active'
                            ? 'Publicado'
                            : item.status === 'inactive'
                              ? 'Desactivado'
                              : 'Borrador'}
                        </span>
                        {item.socialServicesBlock !== 'none' && (
                          <span className="rounded-full bg-arrels-info px-2.5 py-0.5 text-[11px] font-bold text-white">
                            {item.socialServicesBlock}
                          </span>
                        )}
                        {item.pendingRevisionCount > 0 && (
                          <Link
                            href={`/backoffice/reviews/${item.latestPendingRevisionId}`}
                            className="rounded-full bg-arrels-soft px-2.5 py-0.5 text-[11px] font-semibold text-arrels-primary underline"
                          >
                            {item.pendingRevisionCount} pendiente (Diff {item.maxPendingDiffScore})
                          </Link>
                        )}
                      </div>

                      <h3 className="font-editorial text-lg font-bold text-arrels-ink">
                        {item.name}
                      </h3>
                      <p className="text-xs text-arrels-muted">
                        {getDistrictName(item.district)} · {item.address || 'Sin dirección'} ·{' '}
                        {item.directServiceCount} directos / {item.serviceCount} servicios ·
                        Última revisión:{' '}
                        {item.lastReviewedAt
                          ? new Date(item.lastReviewedAt).toLocaleDateString('es-ES')
                          : 'Pendiente'}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {item.hasPublishedVersion && (
                        <button
                          type="button"
                          onClick={() => handleToggleCenterStatus(item)}
                          className="rounded-md border border-arrels-line px-3 py-1.5 text-xs font-medium text-arrels-ink hover:bg-arrels-soft"
                        >
                          {item.status === 'active' ? 'Desactivar' : 'Activar'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleCopyOrGenerateExternalLink(item)}
                        className="rounded-md border border-arrels-border bg-arrels-soft px-3 py-1.5 text-xs font-medium text-arrels-primary hover:bg-arrels-tint/30"
                      >
                        {copiedId === item.id
                          ? '✓ Enlace copiado'
                          : item.externalEditToken
                            ? 'Copiar enlace externo'
                            : 'Generar enlace externo'}
                      </button>
                      <Link
                        href={`/backoffice/centers/${item.id}`}
                        className="rounded-md bg-arrels-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-arrels-hover"
                      >
                        Editar / Histórico
                      </Link>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
