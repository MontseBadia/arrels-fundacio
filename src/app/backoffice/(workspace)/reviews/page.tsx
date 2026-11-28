'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Inbox, Search } from 'lucide-react';
import type { Revision, RevisionStatus } from '@/backend/catalog/domain/types';
import { BARCELONA_DISTRICTS } from '@/backend/shared/domain/value-objects/District';
import { SERVICE_CATEGORIES, type ServiceCategory } from '@/backend/shared/domain/value-objects/Policies';
import { useBackoffice } from '@/components/backoffice/BackofficeContext';
import { PageBody, PageHeader } from '@/components/backoffice/PageHeader';
import { RevisionsTable } from '@/components/backoffice/RevisionsTable';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { CATEGORY_LABELS } from '@/lib/i18n/translations';

const STATUS_TABS: Array<{ value: RevisionStatus; label: string; empty: string }> = [
  { value: 'pending_review', label: 'Por revisar', empty: 'No hay propuestas esperando validación.' },
  { value: 'draft', label: 'Borradores', empty: 'No hay borradores guardados.' },
  { value: 'approved', label: 'Aprobadas', empty: 'Todavía no se ha aprobado ninguna propuesta.' },
  { value: 'rejected', label: 'Rechazadas', empty: 'No hay propuestas rechazadas.' },
];

function isRevisionStatus(v: string | null): v is RevisionStatus {
  return STATUS_TABS.some((t) => t.value === v);
}

function ReviewsInbox() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { apiFetch, pendingCount } = useBackoffice();

  const statusParam = searchParams.get('status');
  const status: RevisionStatus = isRevisionStatus(statusParam) ? statusParam : 'pending_review';

  const [revisions, setRevisions] = useState<Revision[] | null>(null);
  const [search, setSearch] = useState('');
  const [district, setDistrict] = useState('all');
  const [category, setCategory] = useState('all');

  const load = useCallback(async () => {
    setRevisions(null);
    const res = await apiFetch(`/api/backoffice/revisions?status=${status}`);
    if (!res.ok) {
      setRevisions([]);
      return;
    }
    setRevisions(((await res.json()) as { revisions?: Revision[] }).revisions ?? []);
  }, [apiFetch, status]);

  useEffect(() => {
    void load();
  }, [load]);

  function setStatus(next: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (next === 'pending_review') params.delete('status');
    else params.set('status', next);
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (revisions ?? []).filter((rev) => {
      const c = rev.payload.center;
      if (district !== 'all' && c.district !== district) return false;
      if (category !== 'all' && !c.services.some((s) => s.category === (category as ServiceCategory))) {
        return false;
      }
      if (q && !`${c.name} ${c.address} ${rev.createdBy}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [revisions, search, district, category]);

  const hasFilters = Boolean(search.trim()) || district !== 'all' || category !== 'all';
  const activeTab = STATUS_TABS.find((t) => t.value === status)!;

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'Resumen', href: '/backoffice' }, { label: 'Revisiones' }]}
        title="Revisiones"
        description="Propuestas de cambio de las entidades y del equipo. Valida antes de publicar en la guía."
      />

      <PageBody>
        <Tabs value={status} onValueChange={setStatus}>
          <TabsList className="h-auto flex-wrap justify-start">
            {STATUS_TABS.map((t) => (
              <TabsTrigger key={t.value} value={t.value}>
                {t.label}
                {t.value === 'pending_review' && pendingCount > 0 && (
                  <Badge
                    variant="secondary"
                    className="ml-1 h-5 rounded-full px-1.5 tabular-nums text-[11px]"
                  >
                    {pendingCount}
                  </Badge>
                )}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <Card>
          <CardContent className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_200px_220px]">
            <div className="relative sm:col-span-2 lg:col-span-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por centro, dirección o quién la envió…"
                aria-label="Buscar revisiones"
                className="pl-9"
              />
            </div>
            <Select value={district} onValueChange={setDistrict}>
              <SelectTrigger aria-label="Filtrar por distrito">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos los distritos</SelectItem>
                {BARCELONA_DISTRICTS.map((d) => (
                  <SelectItem key={d.id} value={d.id}>
                    {d.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger aria-label="Filtrar por servicio">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos los servicios</SelectItem>
                {SERVICE_CATEGORIES.map((c) => (
                  <SelectItem key={c} value={c}>
                    {CATEGORY_LABELS.es[c]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </CardContent>
        </Card>

        <Card className="overflow-hidden">
          {revisions === null ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <CardContent className="flex flex-col items-center gap-2 py-14 text-center">
              <Inbox className="h-6 w-6 text-muted-foreground" />
              <p className="text-sm font-semibold text-foreground">
                {hasFilters ? 'Ninguna revisión coincide con los filtros' : activeTab.empty}
              </p>
            </CardContent>
          ) : (
            <RevisionsTable revisions={filtered} />
          )}
        </Card>

        {revisions && filtered.length > 0 && (
          <p className="text-xs text-muted-foreground">
            {filtered.length} {filtered.length === 1 ? 'revisión' : 'revisiones'}
            {status === 'pending_review' && ' · las de más cambios aparecen primero'}
          </p>
        )}
      </PageBody>
    </>
  );
}

export default function ReviewsPage() {
  return (
    <Suspense fallback={null}>
      <ReviewsInbox />
    </Suspense>
  );
}
