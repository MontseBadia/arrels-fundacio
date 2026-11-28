'use client';

import React, { useState } from 'react';
import type { Center, FieldDiff, Revision } from '@/backend/catalog/domain/types';
import { BARCELONA_DISTRICTS, type BarcelonaDistrictId } from '@/backend/shared/domain/value-objects/District';
import { formatSchedule } from '@/backend/shared/domain/value-objects/Schedule';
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
      {/* RESUMEN DE DIFF Y PUNTUACIÓN */}
      <section className="rounded-xl border border-arrels-border bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-arrels-primary px-3 py-1 text-xs font-bold text-white">
                Diff Score: {revision.diffScore} pts
              </span>
              {revision.isNewCenter && (
                <span className="rounded-full bg-arrels-info px-3 py-1 text-xs font-bold text-white">
                  Alta nueva
                </span>
              )}
              <span className="rounded-full border border-arrels-border bg-arrels-soft px-2.5 py-0.5 text-xs font-medium text-arrels-primary">
                Origen: {revision.source}
              </span>
              <span className="rounded-full border border-arrels-line bg-arrels-surface px-2.5 py-0.5 text-xs font-medium text-arrels-ink">
                Estado: {revision.status}
              </span>
            </div>
            <h1 className="mt-2 font-editorial text-2xl font-bold text-arrels-ink">
              {proposedCenter.name}
            </h1>
            <p className="text-xs text-arrels-muted">
              Enviado por <strong>{revision.createdBy}</strong> el{' '}
              {new Date(revision.createdAt).toLocaleString('es-ES')}
            </p>
          </div>

          {!isResolved && (
            <button
              type="button"
              onClick={() => setEditingOpen((prev) => !prev)}
              className="rounded-lg border border-arrels-primary bg-arrels-soft px-4 py-2 text-sm font-semibold text-arrels-primary hover:bg-arrels-tint/30"
            >
              {editingOpen ? 'Ocultar editor rápido' : 'Editar propuesta antes de aprobar'}
            </button>
          )}
        </div>

        {/* Lista de diferencias detectadas */}
        <div className="mt-4 border-t border-arrels-line pt-3">
          <h2 className="mb-2 text-xs font-bold uppercase tracking-wide text-arrels-muted">
            Cambios detectados respecto a la versión publicada ({revision.diffs.length})
          </h2>
          {revision.diffs.length === 0 ? (
            <p className="text-xs italic text-arrels-muted">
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
                        <span className="font-semibold">Antes:</span> {formatDiffValue(diff.before)}
                      </div>
                      <div className="truncate" title={formatDiffValue(diff.after)}>
                        <span className="font-semibold">Propuesta:</span> {formatDiffValue(diff.after)}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* EDITOR RÁPIDO SOBRE LA PROPUESTA */}
      {editingOpen && !isResolved && (
        <section className="rounded-xl border-2 border-arrels-primary bg-arrels-soft/60 p-5">
          <h2 className="mb-3 font-editorial text-lg font-bold text-arrels-ink">
            Ajustar propuesta antes de validar
          </h2>
          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-arrels-ink">Nombre</label>
              <input
                type="text"
                value={proposedCenter.name}
                onChange={(e) => setProposedCenter({ ...proposedCenter, name: e.target.value })}
                className="w-full rounded-md border border-arrels-line bg-white px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-arrels-ink">Dirección</label>
              <input
                type="text"
                value={proposedCenter.address}
                onChange={(e) => setProposedCenter({ ...proposedCenter, address: e.target.value })}
                className="w-full rounded-md border border-arrels-line bg-white px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-arrels-ink">Distrito</label>
              <select
                value={proposedCenter.district}
                onChange={(e) =>
                  setProposedCenter({
                    ...proposedCenter,
                    district: e.target.value as BarcelonaDistrictId,
                  })
                }
                className="w-full rounded-md border border-arrels-line bg-white px-3 py-1.5 text-sm"
              >
                {BARCELONA_DISTRICTS.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-arrels-ink">
                Teléfono público
              </label>
              <input
                type="text"
                value={proposedCenter.publicPhone ?? ''}
                onChange={(e) =>
                  setProposedCenter({
                    ...proposedCenter,
                    publicPhone: e.target.value || undefined,
                  })
                }
                className="w-full rounded-md border border-arrels-line bg-white px-3 py-1.5 text-sm"
              />
            </div>
            <div className="md:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-arrels-ink">
                Transporte público
              </label>
              <input
                type="text"
                value={proposedCenter.publicTransport ?? ''}
                onChange={(e) =>
                  setProposedCenter({
                    ...proposedCenter,
                    publicTransport: e.target.value || undefined,
                  })
                }
                className="w-full rounded-md border border-arrels-line bg-white px-3 py-1.5 text-sm"
              />
            </div>
          </div>

          {proposedCenter.services.length > 0 && (
            <div className="mt-4 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wide text-arrels-ink">
                Estructurar horarios de servicios propuestos
              </h3>
              {proposedCenter.services.map((srv, idx) => (
                <div key={srv.id} className="rounded-lg border border-arrels-border bg-white p-3">
                  <div className="mb-2 text-xs font-bold text-arrels-primary">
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
                </div>
              ))}
            </div>
          )}

          <div className="mt-4 flex justify-end">
            <button
              type="button"
              disabled={busy}
              onClick={() => onSaveEdit(proposedCenter, reviewNote)}
              className="rounded-lg bg-arrels-primary px-4 py-2 text-sm font-semibold text-white hover:bg-arrels-hover disabled:opacity-50"
            >
              {busy ? 'Guardando...' : 'Guardar ajustes en la propuesta'}
            </button>
          </div>
        </section>
      )}

      {/* COMPARATIVA LADO A LADO */}
      <section className="grid gap-4 lg:grid-cols-2">
        {/* Columna izquierda: Publicado */}
        <div className="rounded-xl border border-arrels-line bg-white p-5">
          <div className="mb-3 flex items-center justify-between border-b border-arrels-line pb-2">
            <h2 className="font-editorial text-lg font-bold text-arrels-ink">
              Versión publicada actual
            </h2>
            <span className="rounded-full bg-arrels-surface px-2.5 py-0.5 text-xs text-arrels-muted">
              En producción
            </span>
          </div>

          {!publishedCenter ? (
            <div className="rounded-lg border border-dashed border-arrels-line bg-arrels-surface p-6 text-center text-sm text-arrels-muted">
              No existe versión publicada previa (se trata de un alta nueva).
            </div>
          ) : (
            <CenterSideColumn center={publishedCenter} changedPaths={changedPaths} />
          )}
        </div>

        {/* Columna derecha: Propuesta */}
        <div className="rounded-xl border-2 border-arrels-border bg-white p-5">
          <div className="mb-3 flex items-center justify-between border-b border-arrels-line pb-2">
            <h2 className="font-editorial text-lg font-bold text-arrels-primary">
              Propuesta pendiente de validar
            </h2>
            <span className="rounded-full bg-arrels-soft px-2.5 py-0.5 text-xs font-semibold text-arrels-primary">
              Borrador / Propuesta
            </span>
          </div>

          <CenterSideColumn center={proposedCenter} changedPaths={changedPaths} highlightProposed />
        </div>
      </section>

      {/* DECISIÓN DEL REVISOR */}
      {!isResolved && (
        <section className="rounded-xl border border-arrels-border bg-white p-5 shadow-sm">
          <h2 className="mb-2 font-editorial text-lg font-bold text-arrels-ink">
            Resolución del equipo Arrels
          </h2>
          <div className="mb-4">
            <label className="mb-1 block text-xs font-semibold text-arrels-ink">
              Nota interna de revisión / motivo de rechazo (opcional)
            </label>
            <input
              type="text"
              value={reviewNote}
              onChange={(e) => setReviewNote(e.target.value)}
              placeholder="Ej: Confirmado horario actualizado; o motivo si se descarta"
              className="w-full rounded-md border border-arrels-line px-3 py-2 text-sm text-arrels-ink"
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => onReject(reviewNote)}
              className="rounded-lg border border-red-300 bg-white px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
            >
              Rechazar / Descartar propuesta
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => onApprove(reviewNote)}
              className="rounded-lg bg-arrels-success px-5 py-2 text-sm font-semibold text-white hover:bg-arrels-success-dark disabled:opacity-50"
            >
              {busy ? 'Publicando...' : 'Validar y Publicar en la guía'}
            </button>
          </div>
        </section>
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
        <span className="font-semibold text-arrels-muted">Nombre: </span>
        <span className="text-arrels-ink">{center.name}</span>
      </div>
      <div className={rowHighlight('center.address')}>
        <span className="font-semibold text-arrels-muted">Dirección: </span>
        <span className="text-arrels-ink">{center.address}</span>
      </div>
      <div className={rowHighlight('center.district')}>
        <span className="font-semibold text-arrels-muted">Distrito: </span>
        <span className="text-arrels-ink">{center.district}</span>
      </div>
      <div className={rowHighlight('center.publicTransport')}>
        <span className="font-semibold text-arrels-muted">Transporte: </span>
        <span className="text-arrels-ink">{center.publicTransport || '—'}</span>
      </div>
      <div className={rowHighlight('center.publicPhone')}>
        <span className="font-semibold text-arrels-muted">Teléfono público: </span>
        <span className="text-arrels-ink">{center.publicPhone || '—'}</span>
      </div>
      <div className={rowHighlight('center.status')}>
        <span className="font-semibold text-arrels-muted">Estado: </span>
        <span className="text-arrels-ink">{center.status}</span>
      </div>

      <div className="border-t border-arrels-line pt-3">
        <div className="mb-2 font-semibold text-arrels-ink">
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
                    : 'border-arrels-line bg-arrels-surface'
                }`}
              >
                <div className="flex items-center justify-between font-semibold text-arrels-ink">
                  <span>
                    {CATEGORY_LABELS.es[srv.category]} {srv.name ? `· ${srv.name}` : ''}
                  </span>
                  <span className="text-[11px] text-arrels-muted">
                    {srv.accessType === 'direct_access' ? 'Directo' : 'Derivación'} · {srv.status}
                  </span>
                </div>
                <div className="mt-1 text-[11px] text-arrels-muted">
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
