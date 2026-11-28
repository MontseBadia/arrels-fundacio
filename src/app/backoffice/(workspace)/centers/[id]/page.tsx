'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  AlertCircle,
  ExternalLink,
  History,
  Inbox,
  Link2,
  MoreHorizontal,
  Pencil,
  Power,
  PowerOff,
  RefreshCw,
} from 'lucide-react';
import type { Center, CenterRecord, Revision, Snapshot } from '@/backend/catalog/domain/types';
import { getDistrictName } from '@/backend/shared/domain/value-objects/District';
import { useBackoffice } from '@/components/backoffice/BackofficeContext';
import {
  CenterEditorForm,
  type CenterFormAction,
  type CenterFormSubmitPayload,
} from '@/components/backoffice/CenterEditorForm';
import { CenterHistoryTimeline } from '@/components/backoffice/CenterHistoryTimeline';
import { copyExternalLink } from '@/components/backoffice/external-link';
import { PageBody, PageHeader } from '@/components/backoffice/PageHeader';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { CENTER_STATUS_LABELS, CENTER_STATUS_VARIANT, formatRelative, isStale } from '@/lib/backoffice/labels';

interface CenterDetailResponse {
  center: CenterRecord;
  revisions: Revision[];
  snapshots: Snapshot[];
}

type ConfirmKind = 'toggle' | 'rotate' | null;

export default function CenterDetailPage() {
  const params = useParams<{ id: string }>();
  const centerId = params.id;
  const { apiFetch, refreshPendingCount } = useBackoffice();

  const [detail, setDetail] = useState<CenterDetailResponse | null>(null);
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [tab, setTab] = useState<'editor' | 'history'>('editor');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmKind>(null);

  const loadCenter = useCallback(async () => {
    setLoadError(null);
    const [detailRes, historyRes] = await Promise.all([
      apiFetch(`/api/backoffice/centers/${centerId}`),
      apiFetch(`/api/backoffice/centers/${centerId}/history`),
    ]);
    if (!detailRes.ok) {
      const err = (await detailRes.json().catch(() => ({}))) as { error?: string };
      setLoadError(err.error || 'No se ha encontrado el centro');
      return;
    }
    const detailJson = (await detailRes.json()) as CenterDetailResponse;
    const historyJson = historyRes.ok
      ? ((await historyRes.json()) as { snapshots: Snapshot[] })
      : { snapshots: detailJson.snapshots };
    setDetail(detailJson);
    setSnapshots(historyJson.snapshots ?? []);
  }, [apiFetch, centerId]);

  useEffect(() => {
    void loadCenter();
  }, [loadCenter]);

  const editableCenter: Center | null = detail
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

  const pendingRevisions = detail?.revisions.filter((r) => r.status === 'pending_review') ?? [];

  async function handleSubmit(payload: CenterFormSubmitPayload, action: CenterFormAction) {
    setSubmitting(true);
    try {
      const saveRes = await apiFetch('/api/backoffice/revisions', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          centerId,
          status: action === 'draft' ? 'draft' : 'pending_review',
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
        const approveRes = await apiFetch(`/api/backoffice/revisions/${saveJson.revision.id}/approve`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ reviewNote: payload.reviewNote || null }),
        });
        const approveJson = (await approveRes.json()) as { error?: string };
        if (!approveRes.ok) throw new Error(approveJson.error || 'No se pudo publicar la ficha');
        toast.success('Publicado en la guía', {
          description: 'La guía digital y los PDF ya muestran los cambios.',
        });
      } else if (action === 'draft') {
        toast.success('Borrador guardado');
      } else {
        toast.success('Enviado a revisión', { description: 'Aparecerá en la bandeja de Revisiones.' });
      }

      await Promise.all([loadCenter(), refreshPendingCount()]);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleStatus() {
    if (!detail) return;
    const nextStatus = detail.center.status === 'active' ? 'inactive' : 'active';
    const res = await apiFetch(`/api/backoffice/centers/${centerId}/status`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ status: nextStatus }),
    });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) {
      toast.error(json.error || 'No se pudo cambiar el estado');
      return;
    }
    toast.success(nextStatus === 'active' ? 'El centro vuelve a estar en la guía' : 'Centro retirado de la guía');
    await loadCenter();
  }

  async function handleRotateToken() {
    const res = await apiFetch(`/api/backoffice/centers/${centerId}/token`, { method: 'POST' });
    if (!res.ok) {
      toast.error('No se pudo generar un enlace nuevo');
      return;
    }
    toast.success('Enlace nuevo generado', { description: 'El enlace anterior ya no funciona.' });
    await loadCenter();
  }

  async function handleCopyLink() {
    if (!detail) return;
    const created = await copyExternalLink(apiFetch, centerId, detail.center.externalEditToken);
    if (created) await loadCenter();
  }

  const name = editableCenter?.name;
  const isActive = detail?.center.status === 'active';
  const stale = detail ? isActive && isStale(detail.center.lastReviewedAt) : false;

  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: 'Resumen', href: '/backoffice' },
          { label: 'Centros', href: '/backoffice/centers' },
          { label: name ?? 'Centro' },
        ]}
        title={loadError ? 'Centro no encontrado' : name}
        description={
          editableCenter
            ? [editableCenter.address, getDistrictName(editableCenter.district)].filter(Boolean).join(' · ')
            : undefined
        }
        meta={
          detail && (
            <>
              <Badge variant={CENTER_STATUS_VARIANT[detail.center.status]}>
                {CENTER_STATUS_LABELS[detail.center.status]}
              </Badge>
              {detail.center.socialServicesBlock !== 'none' && (
                <Badge variant="info">{detail.center.socialServicesBlock}</Badge>
              )}
              <span className={`text-xs ${stale ? 'font-semibold text-arrels-warning' : 'text-muted-foreground'}`}>
                Verificado: {formatRelative(detail.center.lastReviewedAt).toLowerCase()}
              </span>
            </>
          )
        }
        actions={
          detail && (
            <>
              <Button type="button" variant="outline" onClick={() => void handleCopyLink()}>
                <Link2 className="h-4 w-4" />
                Copiar enlace para la entidad
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button type="button" variant="outline" size="icon" aria-label="Más acciones">
                    <MoreHorizontal className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {detail.center.externalEditToken && (
                    <DropdownMenuItem asChild>
                      <Link href={`/actualizar/${detail.center.externalEditToken}`} target="_blank">
                        <ExternalLink />
                        Ver formulario de la entidad
                      </Link>
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem onSelect={() => setConfirm('rotate')}>
                    <RefreshCw />
                    Generar enlace nuevo
                  </DropdownMenuItem>
                  {detail.center.published && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onSelect={() => setConfirm('toggle')}>
                        {isActive ? <PowerOff /> : <Power />}
                        {isActive ? 'Retirar de la guía' : 'Volver a publicar'}
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          )
        }
      />

      <PageBody>
        {loadError ? (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>{loadError}</AlertTitle>
            <AlertDescription>
              <Link href="/backoffice/centers" className="underline">
                Volver al listado de centros
              </Link>
            </AlertDescription>
          </Alert>
        ) : !detail || !editableCenter ? (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
            <div className="space-y-6">
              <Skeleton className="h-[420px]" />
              <Skeleton className="h-48" />
            </div>
            <Skeleton className="h-80" />
          </div>
        ) : (
          <>
            {pendingRevisions.length > 0 && (
              <Alert variant="warning">
                <Inbox className="h-4 w-4" />
                <AlertTitle>
                  {pendingRevisions.length === 1
                    ? 'Hay una propuesta de cambio pendiente'
                    : `Hay ${pendingRevisions.length} propuestas de cambio pendientes`}
                </AlertTitle>
                <AlertDescription className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span>Revísala antes de editar para no pisar sus cambios.</span>
                  {pendingRevisions.map((r) => (
                    <Link key={r.id} href={`/backoffice/reviews/${r.id}`} className="font-semibold underline">
                      Revisar ({r.diffs.length} {r.diffs.length === 1 ? 'cambio' : 'cambios'})
                    </Link>
                  ))}
                </AlertDescription>
              </Alert>
            )}

            <Tabs value={tab} onValueChange={(v) => setTab(v as 'editor' | 'history')}>
              <TabsList>
                <TabsTrigger value="editor">
                  <Pencil className="h-3.5 w-3.5" />
                  Ficha
                </TabsTrigger>
                <TabsTrigger value="history">
                  <History className="h-3.5 w-3.5" />
                  Histórico
                  <span className="tabular-nums opacity-70">{snapshots.length}</span>
                </TabsTrigger>
              </TabsList>

              <TabsContent value="editor">
                <CenterEditorForm
                  key={detail.center.updatedAt}
                  mode="backoffice"
                  initialCenter={editableCenter}
                  initialInternal={detail.center.internal}
                  submitting={submitting}
                  onSubmitAction={handleSubmit}
                />
              </TabsContent>

              <TabsContent value="history">
                <CenterHistoryTimeline snapshots={snapshots} />
              </TabsContent>
            </Tabs>
          </>
        )}
      </PageBody>

      <AlertDialog open={confirm !== null} onOpenChange={(open) => !open && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm === 'rotate'
                ? '¿Generar un enlace nuevo?'
                : isActive
                  ? '¿Retirar este centro de la guía?'
                  : '¿Volver a publicar este centro?'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === 'rotate'
                ? 'El enlace que tiene ahora la entidad dejará de funcionar. Tendrás que enviarle el nuevo.'
                : isActive
                  ? 'Dejará de aparecer en la guía digital y en los PDF. Sus datos e histórico se conservan.'
                  : 'Volverá a aparecer en la guía digital y en los PDF con su última versión publicada.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const kind = confirm;
                setConfirm(null);
                void (kind === 'rotate' ? handleRotateToken() : handleToggleStatus());
              }}
            >
              {confirm === 'rotate' ? 'Generar enlace nuevo' : isActive ? 'Retirar de la guía' : 'Publicar'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
