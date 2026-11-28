'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import React, { useCallback, useEffect, useState } from 'react';
import type { Center, CenterRecord, Revision, Snapshot } from '@/backend/catalog/domain/types';
import { BackofficeHeader, type BackofficeUser } from '@/components/backoffice/BackofficeHeader';
import {
  CenterEditorForm,
  type CenterFormSubmitPayload,
} from '@/components/backoffice/CenterEditorForm';
import { CenterHistoryTimeline } from '@/components/backoffice/CenterHistoryTimeline';

interface CenterDetailResponse {
  center: CenterRecord;
  revisions: Revision[];
  snapshots: Snapshot[];
}

export default function CenterDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const centerId = params.id;

  const [user, setUser] = useState<BackofficeUser | null>(null);
  const [detail, setDetail] = useState<CenterDetailResponse | null>(null);
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [tab, setTab] = useState<'editor' | 'history'>('editor');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const loadCenter = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const meRes = await fetch('/api/backoffice/auth/me');
      if (meRes.status === 401) {
        router.push('/backoffice/login');
        return;
      }
      const meJson = (await meRes.json()) as { user: BackofficeUser };
      setUser(meJson.user);

      const [detailRes, historyRes] = await Promise.all([
        fetch(`/api/backoffice/centers/${centerId}`),
        fetch(`/api/backoffice/centers/${centerId}/history`),
      ]);

      if (detailRes.status === 401 || historyRes.status === 401) {
        router.push('/backoffice/login');
        return;
      }
      if (!detailRes.ok) {
        const err = (await detailRes.json()) as { error?: string };
        setError(err.error || 'Centro no encontrado');
        return;
      }

      const detailJson = (await detailRes.json()) as CenterDetailResponse;
      const historyJson = historyRes.ok
        ? ((await historyRes.json()) as { snapshots: Snapshot[] })
        : { snapshots: detailJson.snapshots };

      setDetail(detailJson);
      setSnapshots(historyJson.snapshots ?? []);
    } finally {
      setLoading(false);
    }
  }, [centerId, router]);

  useEffect(() => {
    void loadCenter();
  }, [loadCenter]);

  const initialEditableCenter: Center | null = detail
    ? (detail.center.published ??
      detail.revisions[0]?.payload.center ?? {
        id: detail.center.id,
        name: detail.center.id,
        address: '',
        city: 'Barcelona',
        latitude: null,
        longitude: null,
        district: detail.center.district,
        socialServicesBlock: detail.center.socialServicesBlock,
        status: detail.center.status,
        services: [],
      })
    : null;

  async function handleSubmit(
    payload: CenterFormSubmitPayload,
    action: 'draft' | 'pending_review' | 'publish' | 'external_submit'
  ) {
    setSubmitting(true);
    setNotice(null);
    setError(null);
    try {
      const targetRevStatus = action === 'draft' ? 'draft' : 'pending_review';
      const saveRes = await fetch('/api/backoffice/revisions', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          centerId,
          status: targetRevStatus,
          center: { ...payload.center, id: centerId },
          internal: payload.internal,
          reviewNote: payload.reviewNote || null,
        }),
      });
      const saveJson = (await saveRes.json()) as { revision?: Revision; error?: string };
      if (!saveRes.ok || !saveJson.revision) {
        throw new Error(saveJson.error || 'No se pudo guardar la revisión');
      }

      if (action === 'publish') {
        const approveRes = await fetch(
          `/api/backoffice/revisions/${saveJson.revision.id}/approve`,
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ reviewNote: payload.reviewNote || null }),
          }
        );
        const approveJson = (await approveRes.json()) as { error?: string };
        if (!approveRes.ok) {
          throw new Error(approveJson.error || 'No se pudo publicar la ficha');
        }
        setNotice('Cambios publicados en la guía y guardados en el histórico inmutable.');
      } else {
        setNotice(
          action === 'draft'
            ? 'Borrador guardado correctamente.'
            : 'Propuesta enviada a la bandeja de Pendientes de revisión.'
        );
      }

      await loadCenter();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleStatus() {
    if (!detail) return;
    const nextStatus = detail.center.status === 'active' ? 'inactive' : 'active';
    const res = await fetch(`/api/backoffice/centers/${centerId}/status`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ status: nextStatus }),
    });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) {
      setError(json.error || 'No se pudo cambiar el estado');
      return;
    }
    setNotice(`Estado del centro actualizado a ${nextStatus}.`);
    await loadCenter();
  }

  async function handleRotateToken() {
    const res = await fetch(`/api/backoffice/centers/${centerId}/token`, { method: 'POST' });
    if (!res.ok) return;
    setNotice('Enlace externo regenerado. El enlace anterior ha quedado revocado.');
    await loadCenter();
  }

  async function handleCopyTokenLink() {
    if (!detail?.center.externalEditToken) return;
    const url = `${window.location.origin}/actualizar/${detail.center.externalEditToken}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setNotice(`Enlace externo: ${url}`);
    }
  }

  return (
    <div className="min-h-screen bg-arrels-surface">
      <BackofficeHeader user={user} activeNav="center-detail" />

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <Link href="/backoffice" className="text-sm font-medium text-arrels-primary hover:underline">
            ← Volver al panel principal
          </Link>
          {detail?.center.externalEditToken && (
            <Link
              href={`/actualizar/${detail.center.externalEditToken}`}
              target="_blank"
              className="text-xs font-medium text-arrels-primary hover:underline"
            >
              Abrir formulario externo pre-rellenado ↗
            </Link>
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            {error}
          </div>
        )}
        {notice && (
          <div className="mb-4 rounded-lg border border-green-300 bg-green-50 px-4 py-3 text-sm text-arrels-success-dark">
            {notice}
          </div>
        )}

        {loading || !detail || !initialEditableCenter ? (
          <div className="rounded-xl border border-arrels-line bg-white p-8 text-center text-sm text-arrels-muted">
            Cargando ficha del centro...
          </div>
        ) : (
          <div className="space-y-6">
            {/* CABECERA DE FICHA + ENLACE EXTERNO */}
            <section className="rounded-xl border border-arrels-border bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        detail.center.status === 'active'
                          ? 'bg-green-100 text-arrels-success-dark'
                          : detail.center.status === 'inactive'
                            ? 'bg-gray-200 text-gray-700'
                            : 'bg-amber-100 text-arrels-warning'
                      }`}
                    >
                      {detail.center.status}
                    </span>
                    <span className="text-xs text-arrels-muted">ID: {detail.center.id}</span>
                    <span className="text-xs text-arrels-muted">
                      · Última revisión:{' '}
                      {detail.center.lastReviewedAt
                        ? new Date(detail.center.lastReviewedAt).toLocaleString('es-ES')
                        : 'Pendiente'}
                    </span>
                  </div>
                  <h1 className="mt-2 font-editorial text-2xl font-bold text-arrels-ink">
                    {initialEditableCenter.name}
                  </h1>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {detail.center.published && (
                    <button
                      type="button"
                      onClick={handleToggleStatus}
                      className="rounded-lg border border-arrels-line px-3 py-1.5 text-xs font-semibold text-arrels-ink hover:bg-arrels-soft"
                    >
                      {detail.center.status === 'active' ? 'Desactivar centro' : 'Reactivar centro'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleCopyTokenLink}
                    disabled={!detail.center.externalEditToken}
                    className="rounded-lg border border-arrels-border bg-arrels-soft px-3 py-1.5 text-xs font-semibold text-arrels-primary hover:bg-arrels-tint/30 disabled:opacity-50"
                  >
                    {copied ? '✓ Enlace externo copiado' : 'Copiar enlace externo'}
                  </button>
                  <button
                    type="button"
                    onClick={handleRotateToken}
                    className="rounded-lg border border-arrels-line px-3 py-1.5 text-xs text-arrels-muted hover:bg-arrels-surface hover:text-arrels-ink"
                  >
                    Rotar token
                  </button>
                </div>
              </div>

              {detail.revisions.some((r) => r.status === 'pending_review') && (
                <div className="mt-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  Hay revisiones pendientes para este centro:{' '}
                  {detail.revisions
                    .filter((r) => r.status === 'pending_review')
                    .map((r) => (
                      <Link
                        key={r.id}
                        href={`/backoffice/reviews/${r.id}`}
                        className="mr-3 font-semibold text-arrels-primary underline"
                      >
                        Revisar propuesta (Diff {r.diffScore} pts)
                      </Link>
                    ))}
                </div>
              )}
            </section>

            {/* TABS EDITOR VS HISTÓRICO */}
            <div className="flex border-b border-arrels-line">
              <button
                type="button"
                onClick={() => setTab('editor')}
                className={`border-b-2 px-5 py-2.5 text-sm font-semibold ${
                  tab === 'editor'
                    ? 'border-arrels-primary text-arrels-primary'
                    : 'border-transparent text-arrels-muted hover:text-arrels-ink'
                }`}
              >
                Editor telefónico (Público / Interno)
              </button>
              <button
                type="button"
                onClick={() => setTab('history')}
                className={`border-b-2 px-5 py-2.5 text-sm font-semibold ${
                  tab === 'history'
                    ? 'border-arrels-primary text-arrels-primary'
                    : 'border-transparent text-arrels-muted hover:text-arrels-ink'
                }`}
              >
                Histórico de versiones ({snapshots.length})
              </button>
            </div>

            {tab === 'editor' ? (
              <CenterEditorForm
                key={detail.center.updatedAt}
                mode="backoffice"
                initialCenter={initialEditableCenter}
                initialInternal={detail.center.internal}
                submitting={submitting}
                onSubmitAction={handleSubmit}
              />
            ) : (
              <CenterHistoryTimeline snapshots={snapshots} />
            )}
          </div>
        )}
      </main>
    </div>
  );
}
