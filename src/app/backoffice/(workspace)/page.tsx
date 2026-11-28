'use client';

import Link from 'next/link';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, Clock, EyeOff, FilePlus2, Inbox } from 'lucide-react';
import type { BackofficeCenterListItem } from '@/backend/catalog/application/backoffice/ListCentersUseCase';
import type { Revision } from '@/backend/catalog/domain/types';
import { useBackoffice } from '@/components/backoffice/BackofficeContext';
import { CentersTable } from '@/components/backoffice/CentersTable';
import { PageBody, PageHeader } from '@/components/backoffice/PageHeader';
import { RevisionsTable } from '@/components/backoffice/RevisionsTable';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { daysSince, isStale, STALE_REVIEW_DAYS } from '@/lib/backoffice/labels';

const PREVIEW_ROWS = 5;

interface StatProps {
  label: string;
  value: number | null;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
  href: string;
  highlight?: boolean;
}

function StatCard({ label, value, hint, icon: Icon, href, highlight }: StatProps) {
  return (
    <Link href={href} className="group rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <Card
        className={`h-full transition-colors group-hover:border-primary/50 ${
          highlight ? 'border-primary/40 bg-arrels-soft' : ''
        }`}
      >
        <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
          <CardDescription className="text-sm font-medium text-foreground">{label}</CardDescription>
          <Icon className={`h-4 w-4 ${highlight ? 'text-primary' : 'text-muted-foreground'}`} />
        </CardHeader>
        <CardContent>
          {value === null ? (
            <Skeleton className="h-8 w-14" />
          ) : (
            <div className="text-3xl font-bold tabular-nums tracking-tight text-foreground">{value}</div>
          )}
          <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
        </CardContent>
      </Card>
    </Link>
  );
}

function TableSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-2 p-5 pt-0">
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-12 w-full" />
      ))}
    </div>
  );
}

export default function BackofficeOverviewPage() {
  const { user, apiFetch, refreshPendingCount } = useBackoffice();
  const [centers, setCenters] = useState<BackofficeCenterListItem[] | null>(null);
  const [pending, setPending] = useState<Revision[] | null>(null);

  const load = useCallback(async () => {
    const [cRes, pRes] = await Promise.all([
      apiFetch('/api/backoffice/centers'),
      apiFetch('/api/backoffice/revisions?status=pending_review'),
    ]);
    if (cRes.ok) setCenters(((await cRes.json()) as { centers?: BackofficeCenterListItem[] }).centers ?? []);
    if (pRes.ok) setPending(((await pRes.json()) as { revisions?: Revision[] }).revisions ?? []);
  }, [apiFetch]);

  useEffect(() => {
    void load();
  }, [load]);

  const staleCenters = useMemo(
    () =>
      (centers ?? [])
        .filter((c) => c.status === 'active' && isStale(c.lastReviewedAt))
        .sort((a, b) => (daysSince(b.lastReviewedAt) ?? Infinity) - (daysSince(a.lastReviewedAt) ?? Infinity)),
    [centers]
  );

  const stats = {
    pending: pending?.length ?? null,
    published: centers ? centers.filter((c) => c.status === 'active').length : null,
    hidden: centers ? centers.filter((c) => c.status !== 'active').length : null,
    stale: centers ? staleCenters.length : null,
  };

  const firstName = user.name.split(/\s+/)[0];

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'Resumen' }]}
        title={`Hola, ${firstName}`}
        description="Esto es lo que necesita atención hoy en la Guía de Calle."
        actions={
          <Button asChild>
            <Link href="/backoffice/centers/new">
              <FilePlus2 className="h-4 w-4" />
              Nuevo centro
            </Link>
          </Button>
        }
      />

      <PageBody>
        <section aria-label="Indicadores" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <StatCard
            label="Por revisar"
            value={stats.pending}
            hint="Propuestas esperando validación"
            icon={Inbox}
            href="/backoffice/reviews"
            highlight={Boolean(stats.pending)}
          />
          <StatCard
            label="Publicados"
            value={stats.published}
            hint="Visibles en la guía y el PDF"
            icon={CheckCircle2}
            href="/backoffice/centers?status=active"
          />
          <StatCard
            label="Fichas por verificar"
            value={stats.stale}
            hint={`Sin verificar en más de ${Math.round(STALE_REVIEW_DAYS / 30)} meses`}
            icon={Clock}
            href="/backoffice/centers?status=active&sort=oldest"
          />
          <StatCard
            label="Fuera de la guía"
            value={stats.hidden}
            hint="Desactivados o en borrador"
            icon={EyeOff}
            href="/backoffice/centers?status=hidden"
          />
        </section>

        <Card>
          <CardHeader className="flex-row items-start justify-between gap-4 space-y-0">
            <div className="space-y-1">
              <CardTitle>Revisiones prioritarias</CardTitle>
              <CardDescription>
                Ordenadas por la cantidad de cambios frente a la versión publicada.
              </CardDescription>
            </div>
            <Button asChild variant="outline" size="sm">
              <Link href="/backoffice/reviews">
                Ver todas
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </CardHeader>
          {pending === null ? (
            <TableSkeleton />
          ) : pending.length === 0 ? (
            <CardContent>
              <div className="flex flex-col items-center gap-2 rounded-md border border-dashed border-border py-10 text-center">
                <CheckCircle2 className="h-6 w-6 text-arrels-success" />
                <p className="text-sm font-semibold text-foreground">Bandeja al día</p>
                <p className="text-xs text-muted-foreground">No hay propuestas pendientes de validar.</p>
              </div>
            </CardContent>
          ) : (
            <div className="border-t border-border">
              <RevisionsTable revisions={pending.slice(0, PREVIEW_ROWS)} compact />
            </div>
          )}
        </Card>

        <Card>
          <CardHeader className="flex-row items-start justify-between gap-4 space-y-0">
            <div className="space-y-1">
              <CardTitle>Fichas por verificar</CardTitle>
              <CardDescription>
                Centros publicados que nadie ha confirmado recientemente. Llama o envía el enlace a la entidad.
              </CardDescription>
            </div>
            <Button asChild variant="outline" size="sm">
              <Link href="/backoffice/centers?status=active&sort=oldest">
                Ver todas
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </CardHeader>
          {centers === null ? (
            <TableSkeleton />
          ) : staleCenters.length === 0 ? (
            <CardContent>
              <div className="flex flex-col items-center gap-2 rounded-md border border-dashed border-border py-10 text-center">
                <CheckCircle2 className="h-6 w-6 text-arrels-success" />
                <p className="text-sm font-semibold text-foreground">Todo verificado</p>
                <p className="text-xs text-muted-foreground">Todas las fichas publicadas están al día.</p>
              </div>
            </CardContent>
          ) : (
            <div className="border-t border-border">
              <CentersTable
                centers={staleCenters.slice(0, PREVIEW_ROWS)}
                compact
                onChanged={async () => {
                  await Promise.all([load(), refreshPendingCount()]);
                }}
              />
            </div>
          )}
        </Card>
      </PageBody>
    </>
  );
}
