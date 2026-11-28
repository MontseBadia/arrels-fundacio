'use client';

import React from 'react';
import type { RevisionSource, Snapshot } from '@/backend/catalog/domain/types';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';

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
      <Card className="border-dashed bg-muted">
        <CardContent className="p-6 text-center text-sm text-muted-foreground">
          Este centro aún no tiene snapshots publicados en su histórico.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      {snapshots.map((snap) => (
        <Card key={snap.id}>
          <CardContent className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge>v{snap.versionNumber}</Badge>
                <span className="text-sm font-semibold text-foreground">
                  {snap.published.name}
                </span>
                <Badge variant="secondary">{SOURCE_LABELS[snap.source]}</Badge>
              </div>
              <div className="text-xs text-muted-foreground">
                Publicado el{' '}
                <time dateTime={snap.publishedAt}>
                  {new Date(snap.publishedAt).toLocaleString('es-ES')}
                </time>{' '}
                por <strong className="text-foreground">{snap.publishedBy}</strong>
              </div>
            </div>

            <div className="mt-2 text-xs text-muted-foreground">
              {snap.published.address} · Estado:{' '}
              <strong className="text-foreground">{snap.published.status}</strong> ·{' '}
              {snap.published.services.length} servicios
            </div>

            {snap.diffSummary.length > 0 && (
              <ul className="mt-2.5 flex flex-wrap gap-1.5">
                {snap.diffSummary.map((d, i) => (
                  <li key={`${d.path}-${i}`}>
                    <Badge variant="outline" className="rounded-md font-normal">
                      {d.label} (+{d.weight})
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
