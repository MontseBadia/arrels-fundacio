'use client';

import React from 'react';
import { History } from 'lucide-react';
import type { Snapshot } from '@/backend/catalog/domain/types';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { CENTER_STATUS_LABELS, formatDateTime, SOURCE_LABELS } from '@/lib/backoffice/labels';

interface CenterHistoryTimelineProps {
  snapshots: Snapshot[];
}

export function CenterHistoryTimeline({ snapshots }: CenterHistoryTimelineProps) {
  if (snapshots.length === 0) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-2 py-14 text-center">
          <History className="h-6 w-6 text-muted-foreground" />
          <p className="text-sm font-semibold text-foreground">Sin versiones publicadas</p>
          <p className="text-xs text-muted-foreground">
            Cada vez que publiques la ficha se guardará aquí una copia con quién y cuándo lo hizo.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent className="p-5">
        <ol className="relative space-y-6 border-l border-border pl-6">
          {snapshots.map((snap, i) => (
            <li key={snap.id} className="relative">
              <span
                aria-hidden="true"
                className={`absolute -left-[31px] top-1 h-3 w-3 rounded-full border-2 border-background ${
                  i === 0 ? 'bg-primary' : 'bg-border'
                }`}
              />
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={i === 0 ? 'default' : 'secondary'}>Versión {snap.versionNumber}</Badge>
                {i === 0 && <span className="text-xs font-semibold text-primary">Actual</span>}
                <span className="text-xs text-muted-foreground">
                  <time dateTime={snap.publishedAt}>{formatDateTime(snap.publishedAt)}</time> ·{' '}
                  <strong className="font-semibold text-foreground">{snap.publishedBy}</strong> ·{' '}
                  {SOURCE_LABELS[snap.source]}
                </span>
              </div>
              <p className="mt-1.5 text-sm text-foreground">
                {snap.published.name}
                <span className="text-muted-foreground">
                  {' '}
                  · {CENTER_STATUS_LABELS[snap.published.status]} · {snap.published.services.length}{' '}
                  {snap.published.services.length === 1 ? 'servicio' : 'servicios'}
                </span>
              </p>
              {snap.diffSummary.length > 0 && (
                <ul className="mt-2 flex flex-wrap gap-1.5">
                  {snap.diffSummary.map((d, j) => (
                    <li key={`${d.path}-${j}`}>
                      <Badge variant="outline" className="font-normal">
                        {d.label}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}
