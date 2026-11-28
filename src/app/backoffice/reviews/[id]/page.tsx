'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import React, { useCallback, useEffect, useState } from 'react';
import type { Center, Revision } from '@/backend/catalog/domain/types';
import { BackofficeHeader, type BackofficeUser } from '@/components/backoffice/BackofficeHeader';
import { RevisionDiffView } from '@/components/backoffice/RevisionDiffView';

interface RevisionDetailResponse {
  revision: Revision;
  publishedCenter: Center | null;
}

export default function ReviewDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const revisionId = params.id;

  const [user, setUser] = useState<BackofficeUser | null>(null);
  const [data, setData] = useState<RevisionDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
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

      const res = await fetch(`/api/backoffice/revisions/${revisionId}`);
      if (res.status === 401) {
        router.push('/backoffice/login');
        return;
      }
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        setError(err.error || 'No se pudo cargar la revisión');
        return;
      }
      const detail = (await res.json()) as RevisionDetailResponse;
      setData(detail);
    } finally {
      setLoading(false);
    }
  }, [revisionId, router]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  async function handleSaveEdit(updatedCenter: Center, reviewNote: string) {
    setBusy(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await fetch(`/api/backoffice/revisions/${revisionId}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ center: updatedCenter, reviewNote }),
      });
      const json = (await res.json()) as { revision?: Revision; error?: string };
      if (!res.ok || !json.revision) {
        setError(json.error || 'No se pudo guardar la edición');
        return;
      }
      setData((prev) => (prev ? { ...prev, revision: json.revision! } : prev));
      setSuccessMsg('Propuesta actualizada y diff recalculado.');
    } finally {
      setBusy(false);
    }
  }

  async function handleApprove(reviewNote: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/backoffice/revisions/${revisionId}/approve`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ reviewNote }),
      });
      const json = (await res.json()) as { error?: string; center?: { id: string } };
      if (!res.ok) {
        setError(json.error || 'Error al aprobar la revisión');
        return;
      }
      router.push('/backoffice');
    } finally {
      setBusy(false);
    }
  }

  async function handleReject(reviewNote: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/backoffice/revisions/${revisionId}/reject`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ reviewNote }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(json.error || 'Error al rechazar la revisión');
        return;
      }
      router.push('/backoffice');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-arrels-surface">
      <BackofficeHeader user={user} activeNav="review" />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <div className="mb-4 flex items-center justify-between">
          <Link
            href="/backoffice"
            className="text-sm font-medium text-arrels-primary hover:underline"
          >
            ← Volver a la bandeja de pendientes
          </Link>
          {data?.revision.centerId && (
            <Link
              href={`/backoffice/centers/${data.revision.centerId}`}
              className="text-sm font-medium text-arrels-ink hover:underline"
            >
              Abrir ficha completa del centro ↗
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
        {successMsg && (
          <div className="mb-4 rounded-lg border border-green-300 bg-green-50 px-4 py-3 text-sm text-arrels-success-dark">
            {successMsg}
          </div>
        )}

        {loading ? (
          <div className="rounded-xl border border-arrels-line bg-white p-8 text-center text-sm text-arrels-muted">
            Cargando comparativa de revisión...
          </div>
        ) : data ? (
          <RevisionDiffView
            revision={data.revision}
            publishedCenter={data.publishedCenter}
            onSaveEdit={handleSaveEdit}
            onApprove={handleApprove}
            onReject={handleReject}
            busy={busy}
          />
        ) : null}
      </main>
    </div>
  );
}
