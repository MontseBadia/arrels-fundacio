'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import type { Center, Revision } from '@/backend/catalog/domain/types';
import { BackofficeHeader, type BackofficeUser } from '@/components/backoffice/BackofficeHeader';
import { RevisionDiffView } from '@/components/backoffice/RevisionDiffView';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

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
    <div className="min-h-screen bg-muted">
      <BackofficeHeader user={user} activeNav="review" />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <Button variant="link" size="sm" asChild className="px-0">
            <Link href="/backoffice">
              <ArrowLeft className="h-3.5 w-3.5" />
              Volver a la bandeja de pendientes
            </Link>
          </Button>
          {data?.revision.centerId && (
            <Button variant="link" size="sm" asChild>
              <Link href={`/backoffice/centers/${data.revision.centerId}`}>
                Abrir ficha completa del centro
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </Button>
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
          <Card>
            <CardContent className="p-8 text-center text-sm text-muted-foreground">
              Cargando comparativa de revisión...
            </CardContent>
          </Card>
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
