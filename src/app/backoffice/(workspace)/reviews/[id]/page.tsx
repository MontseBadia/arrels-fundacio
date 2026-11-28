'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { AlertCircle, Building2, Sparkles } from 'lucide-react';
import type { Center, Revision } from '@/backend/catalog/domain/types';
import { getDistrictName } from '@/backend/shared/domain/value-objects/District';
import { useBackoffice } from '@/components/backoffice/BackofficeContext';
import { PageBody, PageHeader } from '@/components/backoffice/PageHeader';
import { RevisionDiffView } from '@/components/backoffice/RevisionDiffView';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { REVISION_STATUS_LABELS, REVISION_STATUS_VARIANT } from '@/lib/backoffice/labels';

interface RevisionDetailResponse {
  revision: Revision;
  publishedCenter: Center | null;
}

export default function ReviewDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const revisionId = params.id;
  const { apiFetch, refreshPendingCount } = useBackoffice();

  const [data, setData] = useState<RevisionDetailResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadDetail = useCallback(async () => {
    setLoadError(null);
    const res = await apiFetch(`/api/backoffice/revisions/${revisionId}`);
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      setLoadError(err.error || 'No se ha encontrado la revisión');
      return;
    }
    setData((await res.json()) as RevisionDetailResponse);
  }, [apiFetch, revisionId]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  async function handleSaveEdit(updatedCenter: Center, reviewNote: string): Promise<boolean> {
    setBusy(true);
    try {
      const res = await apiFetch(`/api/backoffice/revisions/${revisionId}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ center: updatedCenter, reviewNote }),
      });
      const json = (await res.json()) as { revision?: Revision; error?: string };
      if (!res.ok || !json.revision) {
        toast.error(json.error || 'No se pudieron guardar las correcciones');
        return false;
      }
      setData((prev) => (prev ? { ...prev, revision: json.revision! } : prev));
      toast.success('Correcciones guardadas', { description: 'Los cambios se han recalculado.' });
      return true;
    } finally {
      setBusy(false);
    }
  }

  async function resolve(kind: 'approve' | 'reject', reviewNote: string) {
    setBusy(true);
    try {
      const res = await apiFetch(`/api/backoffice/revisions/${revisionId}/${kind}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ reviewNote }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        toast.error(json.error || (kind === 'approve' ? 'No se pudo aprobar' : 'No se pudo rechazar'));
        return;
      }
      const name = data?.revision.payload.center.name ?? 'El centro';
      if (kind === 'approve') {
        toast.success(`«${name}» publicado`, { description: 'La guía y los PDF ya muestran los cambios.' });
      } else {
        toast.success('Propuesta rechazada', { description: 'La ficha publicada no ha cambiado.' });
      }
      await refreshPendingCount();
      router.push('/backoffice/reviews');
    } finally {
      setBusy(false);
    }
  }

  const rev = data?.revision;
  const c = rev?.payload.center;

  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: 'Resumen', href: '/backoffice' },
          { label: 'Revisiones', href: '/backoffice/reviews' },
          { label: c?.name ?? 'Revisión' },
        ]}
        title={loadError ? 'Revisión no encontrada' : c?.name}
        description={c ? [c.address, getDistrictName(c.district)].filter(Boolean).join(' · ') : undefined}
        meta={
          rev && (
            <>
              <Badge variant={REVISION_STATUS_VARIANT[rev.status]}>{REVISION_STATUS_LABELS[rev.status]}</Badge>
              {rev.isNewCenter && (
                <Badge variant="info">
                  <Sparkles className="h-3 w-3" />
                  Alta nueva
                </Badge>
              )}
            </>
          )
        }
        actions={
          rev?.centerId && (
            <Button asChild variant="outline">
              <Link href={`/backoffice/centers/${rev.centerId}`}>
                <Building2 className="h-4 w-4" />
                Ver ficha completa
              </Link>
            </Button>
          )
        }
      />

      <PageBody>
        {loadError ? (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>{loadError}</AlertTitle>
            <AlertDescription>
              <Link href="/backoffice/reviews" className="underline">
                Volver a Revisiones
              </Link>
            </AlertDescription>
          </Alert>
        ) : !data ? (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
            <div className="space-y-6">
              <Skeleton className="h-64" />
              <Skeleton className="h-80" />
            </div>
            <Skeleton className="h-72" />
          </div>
        ) : (
          <RevisionDiffView
            key={data.revision.id}
            revision={data.revision}
            publishedCenter={data.publishedCenter}
            onSaveEdit={handleSaveEdit}
            onApprove={(note) => resolve('approve', note)}
            onReject={(note) => resolve('reject', note)}
            busy={busy}
          />
        )}
      </PageBody>
    </>
  );
}
