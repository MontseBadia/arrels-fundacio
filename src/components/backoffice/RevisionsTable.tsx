'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React from 'react';
import { ChevronRight, Clock, Sparkles } from 'lucide-react';
import type { Revision } from '@/backend/catalog/domain/types';
import { getDistrictName } from '@/backend/shared/domain/value-objects/District';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import {
  formatRelative,
  REVISION_STATUS_LABELS,
  REVISION_STATUS_VARIANT,
  SOURCE_LABELS,
} from '@/lib/backoffice/labels';

/** Prioridad visual a partir del diffScore (más cambios → revisar antes). */
function priority(score: number): { label: string; variant: 'default' | 'warning' | 'secondary' } {
  if (score >= 60) return { label: 'Alta', variant: 'default' };
  if (score >= 20) return { label: 'Media', variant: 'warning' };
  return { label: 'Baja', variant: 'secondary' };
}

interface RevisionsTableProps {
  revisions: Revision[];
  /** Oculta columnas secundarias (para el resumen). */
  compact?: boolean;
}

export function RevisionsTable({ revisions, compact = false }: RevisionsTableProps) {
  const router = useRouter();

  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead>Centro</TableHead>
          <TableHead>Cambios</TableHead>
          {!compact && <TableHead>Origen</TableHead>}
          <TableHead className="whitespace-nowrap">Recibida</TableHead>
          <TableHead className="w-10">
            <span className="sr-only">Abrir</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {revisions.map((rev) => {
          const c = rev.payload.center;
          const href = `/backoffice/reviews/${rev.id}`;
          const prio = priority(rev.diffScore);
          const needsSchedule = c.services.some((s) => s.schedule?.needsScheduleReview);
          const resolved = rev.status === 'approved' || rev.status === 'rejected';
          return (
            <TableRow
              key={rev.id}
              className="cursor-pointer"
              onClick={() => router.push(href)}
            >
              <TableCell className="min-w-[220px] py-3">
                <Link
                  href={href}
                  onClick={(e) => e.stopPropagation()}
                  className="font-semibold text-foreground hover:text-primary hover:underline"
                >
                  {c.name || 'Centro sin nombre'}
                </Link>
                <div className="mt-0.5 text-xs text-muted-foreground">
                  {c.address || 'Sin dirección'} · {getDistrictName(c.district)}
                </div>
              </TableCell>
              <TableCell className="py-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {resolved ? (
                    <Badge variant={REVISION_STATUS_VARIANT[rev.status]}>
                      {REVISION_STATUS_LABELS[rev.status]}
                    </Badge>
                  ) : (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span>
                          <Badge variant={prio.variant} className="tabular-nums">
                            Prioridad {prio.label.toLowerCase()} · {rev.diffScore}
                          </Badge>
                        </span>
                      </TooltipTrigger>
                      <TooltipContent>
                        Puntuación de cambios respecto a la versión publicada
                      </TooltipContent>
                    </Tooltip>
                  )}
                  {rev.isNewCenter && (
                    <Badge variant="info">
                      <Sparkles className="h-3 w-3" />
                      Alta nueva
                    </Badge>
                  )}
                  {needsSchedule && (
                    <Badge variant="warning">
                      <Clock className="h-3 w-3" />
                      Revisar horario
                    </Badge>
                  )}
                </div>
                {!compact && rev.diffs.length > 0 && (
                  <p className="mt-1.5 line-clamp-1 text-xs text-muted-foreground">
                    {rev.diffs
                      .slice(0, 3)
                      .map((d) => d.label)
                      .join(' · ')}
                    {rev.diffs.length > 3 && ` · +${rev.diffs.length - 3} más`}
                  </p>
                )}
              </TableCell>
              {!compact && (
                <TableCell className="whitespace-nowrap py-3">
                  <div className="text-xs font-medium text-foreground">{SOURCE_LABELS[rev.source]}</div>
                  <div className="text-xs text-muted-foreground">{rev.createdBy}</div>
                </TableCell>
              )}
              <TableCell className="whitespace-nowrap py-3 text-xs text-muted-foreground">
                {formatRelative(rev.createdAt)}
              </TableCell>
              <TableCell className="py-3 text-right">
                <Button
                  asChild
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  onClick={(e) => e.stopPropagation()}
                >
                  <Link href={href} aria-label={`Revisar ${c.name}`}>
                    <ChevronRight className="h-4 w-4" />
                  </Link>
                </Button>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
