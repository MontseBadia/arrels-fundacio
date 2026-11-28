'use client';

import React from 'react';
import type { RevisionSource, Snapshot } from '@/backend/catalog/domain/types';

const SOURCE_LABELS: Record<RevisionSource, string> = {
  internal: 'Edición interna Arrels',
  external_form: 'Formulario entidad externa',
  excel_import: 'Importación Excel inicial',
};

interface CenterHistoryTimelineProps {
  snapshots: Snapshot[];
}

export function CenterHistoryTimeline({ snapshots }: CenterHistoryTimelineProps) {
  if (snapshots.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-arrels-border bg-arrels-surface p-6 text-center text-sm text-arrels-muted">
        Este centro aún no tiene snapshots publicados en su histórico.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {snapshots.map((snap) => (
        <article
          key={snap.id}
          className="rounded-xl border border-arrels-line bg-white p-4 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="rounded-full bg-arrels-primary px-2.5 py-0.5 text-xs font-bold text-white">
                v{snap.versionNumber}
              </span>
              <span className="text-sm font-semibold text-arrels-ink">
                {snap.published.name}
              </span>
              <span className="rounded-full border border-arrels-border bg-arrels-soft px-2.5 py-0.5 text-[11px] font-medium text-arrels-primary">
                {SOURCE_LABELS[snap.source]}
              </span>
            </div>
            <div className="text-xs text-arrels-muted">
              Publicado el{' '}
              <time dateTime={snap.publishedAt}>
                {new Date(snap.publishedAt).toLocaleString('es-ES')}
              </time>{' '}
              por <strong className="text-arrels-ink">{snap.publishedBy}</strong>
            </div>
          </div>

          <div className="mt-2 text-xs text-arrels-muted">
            {snap.published.address} · Estado:{' '}
            <strong className="text-arrels-ink">{snap.published.status}</strong> ·{' '}
            {snap.published.services.length} servicios
          </div>

          {snap.diffSummary.length > 0 && (
            <ul className="mt-2.5 flex flex-wrap gap-1.5">
              {snap.diffSummary.map((d, i) => (
                <li
                  key={`${d.path}-${i}`}
                  className="rounded border border-arrels-line bg-arrels-surface px-2 py-0.5 text-[11px] text-arrels-ink"
                >
                  {d.label} (+{d.weight})
                </li>
              ))}
            </ul>
          )}
        </article>
      ))}
    </div>
  );
}
