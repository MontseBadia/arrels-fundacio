'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Building2, FilePlus2, Search } from 'lucide-react';
import type { BackofficeCenterListItem } from '@/backend/catalog/application/backoffice/ListCentersUseCase';
import { BARCELONA_DISTRICTS } from '@/backend/shared/domain/value-objects/District';
import { SERVICE_CATEGORIES, type ServiceCategory } from '@/backend/shared/domain/value-objects/Policies';
import { useBackoffice } from '@/components/backoffice/BackofficeContext';
import { CentersTable } from '@/components/backoffice/CentersTable';
import { PageBody, PageHeader } from '@/components/backoffice/PageHeader';
import { Button } from '@/components/ui/button';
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
import { daysSince } from '@/lib/backoffice/labels';
import { CATEGORY_LABELS } from '@/lib/i18n/translations';

type StatusFilter = 'all' | 'active' | 'hidden';
type SortKey = 'name' | 'oldest' | 'pending';

const STATUS_TABS: Array<{ value: StatusFilter; label: string }> = [
  { value: 'all', label: 'Todos' },
  { value: 'active', label: 'Publicados' },
  { value: 'hidden', label: 'Fuera de la guía' },
];

function CentersDirectory() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { apiFetch, refreshPendingCount } = useBackoffice();

  const statusParam = searchParams.get('status');
  const status: StatusFilter = statusParam === 'active' || statusParam === 'hidden' ? statusParam : 'all';
  const sortParam = searchParams.get('sort');
  const sort: SortKey = sortParam === 'oldest' || sortParam === 'pending' ? sortParam : 'name';

  const [centers, setCenters] = useState<BackofficeCenterListItem[] | null>(null);
  const [search, setSearch] = useState('');
  const [district, setDistrict] = useState('all');
  const [category, setCategory] = useState('all');

  const load = useCallback(async () => {
    const res = await apiFetch('/api/backoffice/centers');
    if (!res.ok) {
      setCenters([]);
      return;
    }
    setCenters(((await res.json()) as { centers?: BackofficeCenterListItem[] }).centers ?? []);
  }, [apiFetch]);

  useEffect(() => {
    void load();
  }, [load]);

  function setParam(key: string, value: string, defaultValue: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (value === defaultValue) params.delete(key);
    else params.set(key, value);
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  const counts = useMemo(() => {
    const all = centers ?? [];
    return {
      all: all.length,
      active: all.filter((c) => c.status === 'active').length,
      hidden: all.filter((c) => c.status !== 'active').length,
    };
  }, [centers]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = (centers ?? []).filter((c) => {
      if (status === 'active' && c.status !== 'active') return false;
      if (status === 'hidden' && c.status === 'active') return false;
      if (district !== 'all' && c.district !== district) return false;
      if (category !== 'all' && !c.categories.includes(category as ServiceCategory)) return false;
      if (q && !`${c.name} ${c.address}`.toLowerCase().includes(q)) return false;
      return true;
    });
    return list.sort((a, b) => {
      if (sort === 'oldest') {
        return (daysSince(b.lastReviewedAt) ?? Infinity) - (daysSince(a.lastReviewedAt) ?? Infinity);
      }
      if (sort === 'pending') {
        return (b.maxPendingDiffScore ?? -1) - (a.maxPendingDiffScore ?? -1) || a.name.localeCompare(b.name);
      }
      return a.name.localeCompare(b.name, 'es');
    });
  }, [centers, search, status, district, category, sort]);

  const hasFilters = Boolean(search.trim()) || district !== 'all' || category !== 'all';

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'Resumen', href: '/backoffice' }, { label: 'Centros' }]}
        title="Centros"
        description="Todas las fichas de recursos de la guía, publicadas o no."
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
        <Tabs value={status} onValueChange={(v) => setParam('status', v, 'all')}>
          <TabsList className="h-auto flex-wrap justify-start">
            {STATUS_TABS.map((t) => (
              <TabsTrigger key={t.value} value={t.value}>
                {t.label}
                {centers && <span className="tabular-nums opacity-70">{counts[t.value]}</span>}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <Card>
          <CardContent className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_190px_220px_220px]">
            <div className="relative sm:col-span-2 lg:col-span-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por nombre o dirección…"
                aria-label="Buscar centros"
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
            <Select value={sort} onValueChange={(v) => setParam('sort', v, 'name')}>
              <SelectTrigger aria-label="Ordenar">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="name">Orden alfabético</SelectItem>
                <SelectItem value="oldest">Verificación más antigua</SelectItem>
                <SelectItem value="pending">Con cambios pendientes</SelectItem>
              </SelectContent>
            </Select>
          </CardContent>
        </Card>

        <Card className="overflow-hidden">
          {centers === null ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <CardContent className="flex flex-col items-center gap-2 py-14 text-center">
              <Building2 className="h-6 w-6 text-muted-foreground" />
              <p className="text-sm font-semibold text-foreground">
                {hasFilters ? 'Ningún centro coincide con los filtros' : 'No hay centros en esta vista'}
              </p>
            </CardContent>
          ) : (
            <CentersTable
              centers={filtered}
              onChanged={async () => {
                await Promise.all([load(), refreshPendingCount()]);
              }}
            />
          )}
        </Card>

        {centers && filtered.length > 0 && (
          <p className="text-xs text-muted-foreground">
            {filtered.length} {filtered.length === 1 ? 'centro' : 'centros'}
          </p>
        )}
      </PageBody>
    </>
  );
}

export default function CentersPage() {
  return (
    <Suspense fallback={null}>
      <CentersDirectory />
    </Suspense>
  );
}
