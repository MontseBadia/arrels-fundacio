'use client';

import React, { useState } from 'react';
import type { Center, FieldDiff, Revision } from '@/backend/catalog/domain/types';
import {
  BARCELONA_DISTRICTS,
  type BarcelonaDistrictId,
} from '@/backend/shared/domain/value-objects/District';
import { formatSchedule } from '@/backend/shared/domain/value-objects/Schedule';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { CATEGORY_LABELS } from '@/lib/i18n/translations';
import { ScheduleEditor } from './ScheduleEditor';

interface RevisionDiffViewProps {
  revision: Revision;
  publishedCenter: Center | null;
  onSaveEdit: (updatedCenter: Center, reviewNote: string) => Promise<void>;
  onApprove: (reviewNote: string) => Promise<void>;
  onReject: (reviewNote: string) => Promise<void>;
  busy?: boolean;
}

function changeBadgeClass(changeType: FieldDiff['changeType']): string {
  if (changeType === 'added') return 'bg-green-100 text-arrels-success-dark border-green-300';
  if (changeType === 'removed') return 'bg-red-100 text-red-800 border-red-300';
  return 'bg-amber-100 text-arrels-warning border-amber-300';
}

function formatDiffValue(val: unknown): string {
  if (val === undefined || val === null || val === '') return '—';
  if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
    return String(val);
  }
  return JSON.stringify(val);
}

export function RevisionDiffView({
  revision,
  publishedCenter,
  onSaveEdit,
  onApprove,
  onReject,
  busy = false,
}: RevisionDiffViewProps) {
  const [proposedCenter, setProposedCenter] = useState<Center>(revision.payload.center);
  const [reviewNote, setReviewNote] = useState<string>(revision.reviewNote ?? '');
  const [editingOpen, setEditingOpen] = useState(false);

  const isResolved = revision.status === 'approved' || revision.status === 'rejected';
  const changedPaths = new Set(revision.diffs.map((d) => d.path));

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge>Diff Score: {revision.diffScore} pts</Badge>
                {revision.isNewCenter && (
                  <Badge className="bg-arrels-info text-white">Alta nueva</Badge>
                )}
                <Badge variant="secondary">Origen: {revision.source}</Badge>
                <Badge variant="outline">Estado: {revision.status}</Badge>
              </div>
              <h1 className="mt-2 font-editorial text-2xl font-bold text-foreground">
                {proposedCenter.name}
              </h1>
              <p className="text-xs text-muted-foreground">
                Enviado por <strong className="text-foreground">{revision.createdBy}</strong> el{' '}
                {new Date(revision.createdAt).toLocaleString('es-ES')}
              </p>
            </div>

            {!isResolved && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => setEditingOpen((prev) => !prev)}
              >
                {editingOpen ? 'Ocultar editor rápido' : 'Editar propuesta antes de aprobar'}
              </Button>
            )}
          </div>

          <div className="mt-4 border-t border-arrels-line pt-3">
            <h2 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">
              Cambios detectados respecto a la versión publicada ({revision.diffs.length})
            </h2>
            {revision.diffs.length === 0 ? (
              <p className="text-xs italic text-muted-foreground">
                Sin diferencias respecto a la versión publicada vigente.
              </p>
            ) : (
              <div className="grid gap-2 md:grid-cols-2">
                {revision.diffs.map((diff, idx) => (
                  <div
                    key={`${diff.path}-${idx}`}
                    className={`rounded-lg border px-3 py-2 text-xs ${changeBadgeClass(diff.changeType)}`}
                  >
                    <div className="flex items-center justify-between font-semibold">
                      <span>{diff.label}</span>
                      <span>+{diff.weight} pts</span>
                    </div>
                    {diff.changeType === 'modified' && (
                      <div className="mt-1 grid grid-cols-2 gap-2 text-[11px] opacity-90">
                        <div className="truncate" title={formatDiffValue(diff.before)}>
                          <span className="font-semibold">Antes:</span>{' '}
                          {formatDiffValue(diff.before)}
                        </div>
                        <div className="truncate" title={formatDiffValue(diff.after)}>
                          <span className="font-semibold">Propuesta:</span>{' '}
                          {formatDiffValue(diff.after)}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {editingOpen && !isResolved && (
        <Card className="border-2 border-primary bg-secondary/60">
          <CardContent className="p-5">
            <h2 className="mb-3 font-editorial text-lg font-bold text-foreground">
              Ajustar propuesta antes de validar
            </h2>
            <div className="grid gap-3 md:grid-cols-2">
              <div className="space-y-1">
                <Label>Nombre</Label>
                <Input
                  type="text"
                  value={proposedCenter.name}
                  onChange={(e) => setProposedCenter({ ...proposedCenter, name: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>Dirección</Label>
                <Input
                  type="text"
                  value={proposedCenter.address}
                  onChange={(e) =>
                    setProposedCenter({ ...proposedCenter, address: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1">
                <Label>Distrito</Label>
                <Select
                  value={proposedCenter.district}
                  onValueChange={(v) =>
                    setProposedCenter({
                      ...proposedCenter,
                      district: v as BarcelonaDistrictId,
                    })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {BARCELONA_DISTRICTS.map((d) => (
                      <SelectItem key={d.id} value={d.id}>
                        {d.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Teléfono público</Label>
                <Input
                  type="text"
                  value={proposedCenter.publicPhone ?? ''}
                  onChange={(e) =>
                    setProposedCenter({
                      ...proposedCenter,
                      publicPhone: e.target.value || undefined,
                    })
                  }
                />
              </div>
              <div className="space-y-1 md:col-span-2">
                <Label>Transporte público</Label>
                <Input
                  type="text"
                  value={proposedCenter.publicTransport ?? ''}
                  onChange={(e) =>
                    setProposedCenter({
                      ...proposedCenter,
                      publicTransport: e.target.value || undefined,
                    })
                  }
                />
              </div>
            </div>

            {proposedCenter.services.length > 0 && (
              <div className="mt-4 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wide text-foreground">
                  Estructurar horarios de servicios propuestos
                </h3>
                {proposedCenter.services.map((srv, idx) => (
                  <Card key={srv.id}>
                    <CardContent className="p-3">
                      <div className="mb-2 text-xs font-bold text-primary">
                        {CATEGORY_LABELS.es[srv.category]}
                      </div>
                      <ScheduleEditor
                        value={srv.schedule}
                        onChange={(nextSchedule) =>
                          setProposedCenter((prev) => ({
                            ...prev,
                            services: prev.services.map((s, i) =>
                              i === idx ? { ...s, schedule: nextSchedule } : s
                            ),
                          }))
                        }
                      />
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}

            <div className="mt-4 flex justify-end">
              <Button
                type="button"
                disabled={busy}
                onClick={() => onSaveEdit(proposedCenter, reviewNote)}
              >
                {busy ? 'Guardando...' : 'Guardar ajustes en la propuesta'}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <section className="grid gap-4 lg:grid-cols-2">
        <Card className="border-arrels-line">
          <CardContent className="p-5">
            <div className="mb-3 flex items-center justify-between border-b border-arrels-line pb-2">
              <h2 className="font-editorial text-lg font-bold text-foreground">
                Versión publicada actual
              </h2>
              <Badge variant="outline">En producción</Badge>
            </div>

            {!publishedCenter ? (
              <div className="rounded-lg border border-dashed border-arrels-line bg-muted p-6 text-center text-sm text-muted-foreground">
                No existe versión publicada previa (se trata de un alta nueva).
              </div>
            ) : (
              <CenterSideColumn center={publishedCenter} changedPaths={changedPaths} />
            )}
          </CardContent>
        </Card>

        <Card className="border-2 border-border">
          <CardContent className="p-5">
            <div className="mb-3 flex items-center justify-between border-b border-arrels-line pb-2">
              <h2 className="font-editorial text-lg font-bold text-primary">
                Propuesta pendiente de validar
              </h2>
              <Badge variant="secondary">Borrador / Propuesta</Badge>
            </div>

            <CenterSideColumn center={proposedCenter} changedPaths={changedPaths} highlightProposed />
          </CardContent>
        </Card>
      </section>

      {!isResolved && (
        <Card>
          <CardContent className="p-5">
            <h2 className="mb-2 font-editorial text-lg font-bold text-foreground">
              Resolución del equipo Arrels
            </h2>
            <div className="mb-4 space-y-1.5">
              <Label>Nota interna de revisión / motivo de rechazo (opcional)</Label>
              <Input
                type="text"
                value={reviewNote}
                onChange={(e) => setReviewNote(e.target.value)}
                placeholder="Ej: Confirmado horario actualizado; o motivo si se descarta"
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3">
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => onReject(reviewNote)}
                className="border-red-300 text-red-700 hover:bg-red-50 hover:text-red-800"
              >
                Rechazar / Descartar propuesta
              </Button>
              <Button
                type="button"
                disabled={busy}
                onClick={() => onApprove(reviewNote)}
                className="bg-arrels-success text-white hover:bg-arrels-success-dark"
              >
                {busy ? 'Publicando...' : 'Validar y Publicar en la guía'}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function CenterSideColumn({
  center,
  changedPaths,
  highlightProposed = false,
}: {
  center: Center;
  changedPaths: Set<string>;
  highlightProposed?: boolean;
}) {
  const rowHighlight = (path: string) =>
    changedPaths.has(path)
      ? highlightProposed
        ? 'rounded bg-amber-50 px-2 py-1 ring-1 ring-amber-300'
        : 'rounded bg-gray-100 px-2 py-1'
      : 'px-2 py-1';

  return (
    <div className="space-y-3 text-xs">
      <div className={rowHighlight('center.name')}>
        <span className="font-semibold text-muted-foreground">Nombre: </span>
        <span className="text-foreground">{center.name}</span>
      </div>
      <div className={rowHighlight('center.address')}>
        <span className="font-semibold text-muted-foreground">Dirección: </span>
        <span className="text-foreground">{center.address}</span>
      </div>
      <div className={rowHighlight('center.district')}>
        <span className="font-semibold text-muted-foreground">Distrito: </span>
        <span className="text-foreground">{center.district}</span>
      </div>
      <div className={rowHighlight('center.publicTransport')}>
        <span className="font-semibold text-muted-foreground">Transporte: </span>
        <span className="text-foreground">{center.publicTransport || '—'}</span>
      </div>
      <div className={rowHighlight('center.publicPhone')}>
        <span className="font-semibold text-muted-foreground">Teléfono público: </span>
        <span className="text-foreground">{center.publicPhone || '—'}</span>
      </div>
      <div className={rowHighlight('center.status')}>
        <span className="font-semibold text-muted-foreground">Estado: </span>
        <span className="text-foreground">{center.status}</span>
      </div>

      <div className="border-t border-arrels-line pt-3">
        <div className="mb-2 font-semibold text-foreground">
          Servicios ({center.services.length})
        </div>
        <div className="space-y-2">
          {center.services.map((srv) => {
            const serviceChanged =
              changedPaths.has(`services.${srv.id}`) ||
              Array.from(changedPaths).some((p) => p.startsWith(`services.${srv.id}.`));
            return (
              <div
                key={srv.id}
                className={`rounded-lg border p-2.5 ${
                  serviceChanged && highlightProposed
                    ? 'border-amber-400 bg-amber-50'
                    : 'border-arrels-line bg-muted'
                }`}
              >
                <div className="flex items-center justify-between font-semibold text-foreground">
                  <span>
                    {CATEGORY_LABELS.es[srv.category]} {srv.name ? `· ${srv.name}` : ''}
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    {srv.accessType === 'direct_access' ? 'Directo' : 'Derivación'} · {srv.status}
                  </span>
                </div>
                <div className="mt-1 text-[11px] text-muted-foreground">
                  Horario: {formatSchedule(srv.schedule, 'es')}
                </div>
                {srv.schedule.exceptionsNote && (
                  <div className="mt-0.5 text-[11px] text-arrels-warning">
                    Nota horario: {srv.schedule.exceptionsNote}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
