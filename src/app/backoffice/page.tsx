'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { MoreVertical, Plus, Search } from 'lucide-react';
import type { BackofficeCenterListItem } from '@/backend/catalog/application/backoffice/ListCentersUseCase';
import type { Revision, RevisionSource, RevisionStatus } from '@/backend/catalog/domain/types';
import { BARCELONA_DISTRICTS, getDistrictName } from '@/backend/shared/domain/value-objects/District';
import { SERVICE_CATEGORIES, type ServiceCategory } from '@/backend/shared/domain/value-objects/Policies';
import { BackofficeHeader, type BackofficeUser } from '@/components/backoffice/BackofficeHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { CATEGORY_LABELS } from '@/lib/i18n/translations';

const SOURCE_LABELS: Record<RevisionSource, string> = {
  external_form: 'Formulario externo',
  internal: 'Edición interna',
  excel_import: 'Importación Excel',
};

const REVISION_STATUS_LABELS: Record<RevisionStatus, string> = {
  pending_review: 'Pendiente de revisión',
  draft: 'Borrador',
  approved: 'Aprobada',
  rejected: 'Rechazada',
};

type StatusView =
  | 'all_centers'
  | 'center:active'
  | 'center:inactive'
  | 'center:draft_only'
  | 'rev:pending_review'
  | 'rev:draft'
  | 'rev:approved'
  | 'rev:rejected';

export default function BackofficeDashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<BackofficeUser | null>(null);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [statusView, setStatusView] = useState<StatusView>('rev:pending_review');

  // KPI stats
  const [centerStats, setCenterStats] = useState({
    total: 0,
    active: 0,
    inactive: 0,
    draftOnly: 0,
  });
  const [pendingStats, setPendingStats] = useState({
    total: 0,
    external: 0,
    newCenters: 0,
  });

  // Revisiones
  const [revisions, setRevisions] = useState<Revision[]>([]);
  const [loadingRevisions, setLoadingRevisions] = useState(false);

  // Centros
  const [centers, setCenters] = useState<BackofficeCenterListItem[]>([]);
  const [loadingCenters, setLoadingCenters] = useState(false);

  // Filtros unificados
  const [search, setSearch] = useState('');
  const [districtFilter, setDistrictFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const isRevisionView = statusView.startsWith('rev:');
  const activeRevisionStatus = isRevisionView
    ? (statusView.slice(4) as RevisionStatus)
    : null;
  const activeCenterStatus = statusView.startsWith('center:')
    ? statusView.slice(7)
    : 'all';

  const loadKpis = useCallback(async () => {
    const [centersRes, pendingRes] = await Promise.all([
      fetch('/api/backoffice/centers'),
      fetch('/api/backoffice/revisions?status=pending_review'),
    ]);
    if (centersRes.status === 401 || pendingRes.status === 401) {
      router.push('/backoffice/login');
      return;
    }
    if (centersRes.ok) {
      const cJson = (await centersRes.json()) as { centers?: BackofficeCenterListItem[] };
      const all = cJson.centers ?? [];
      setCenterStats({
        total: all.length,
        active: all.filter((c) => c.status === 'active').length,
        inactive: all.filter((c) => c.status === 'inactive').length,
        draftOnly: all.filter((c) => c.status === 'draft_only').length,
      });
    }
    if (pendingRes.ok) {
      const pJson = (await pendingRes.json()) as { revisions?: Revision[] };
      const allPending = pJson.revisions ?? [];
      setPendingStats({
        total: allPending.length,
        external: allPending.filter((r) => r.source === 'external_form').length,
        newCenters: allPending.filter((r) => r.isNewCenter).length,
      });
    }
  }, [router]);

  const loadRevisions = useCallback(
    async (status: RevisionStatus) => {
      setLoadingRevisions(true);
      try {
        const res = await fetch(`/api/backoffice/revisions?status=${status}`);
        if (res.status === 401) {
          router.push('/backoffice/login');
          return;
        }
        const data = (await res.json()) as { revisions?: Revision[] };
        const list = data.revisions ?? [];
        setRevisions(list);
        if (status === 'pending_review') {
          setPendingStats({
            total: list.length,
            external: list.filter((r) => r.source === 'external_form').length,
            newCenters: list.filter((r) => r.isNewCenter).length,
          });
        }
      } finally {
        setLoadingRevisions(false);
      }
    },
    [router]
  );

  const loadCenters = useCallback(async () => {
    setLoadingCenters(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (activeCenterStatus !== 'all') params.set('status', activeCenterStatus);
      if (districtFilter !== 'all') params.set('district', districtFilter);
      if (categoryFilter !== 'all') params.set('category', categoryFilter);

      const res = await fetch(`/api/backoffice/centers?${params.toString()}`);
      if (res.status === 401) {
        router.push('/backoffice/login');
        return;
      }
      const data = (await res.json()) as { centers?: BackofficeCenterListItem[] };
      setCenters(data.centers ?? []);
    } finally {
      setLoadingCenters(false);
    }
  }, [search, activeCenterStatus, districtFilter, categoryFilter, router]);

  useEffect(() => {
    let active = true;
    async function checkAuth() {
      const res = await fetch('/api/backoffice/auth/me');
      if (res.status === 401) {
        router.push('/backoffice/login');
        return;
      }
      const data = (await res.json()) as { user: BackofficeUser };
      if (!active) return;
      setUser(data.user);
      setLoadingAuth(false);
    }
    void checkAuth();
    return () => {
      active = false;
    };
  }, [router]);

  useEffect(() => {
    if (!loadingAuth) {
      void loadKpis();
    }
  }, [loadingAuth, loadKpis]);

  useEffect(() => {
    if (!loadingAuth && activeRevisionStatus) {
      void loadRevisions(activeRevisionStatus);
    }
  }, [loadingAuth, activeRevisionStatus, loadRevisions]);

  useEffect(() => {
    if (!loadingAuth && !isRevisionView) {
      void loadCenters();
    }
  }, [loadingAuth, isRevisionView, loadCenters]);

  const filteredRevisions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return revisions.filter((rev) => {
      const c = rev.payload.center;
      if (districtFilter !== 'all' && c.district !== districtFilter) return false;
      if (
        categoryFilter !== 'all' &&
        !c.services.some((s) => s.category === (categoryFilter as ServiceCategory))
      ) {
        return false;
      }
      if (q) {
        const haystack = `${c.name} ${c.address} ${rev.createdBy}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [revisions, search, districtFilter, categoryFilter]);

  async function handleToggleCenterStatus(item: BackofficeCenterListItem) {
    const nextStatus = item.status === 'active' ? 'inactive' : 'active';
    const res = await fetch(`/api/backoffice/centers/${item.id}/status`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      setFeedback(
        `Centro "${item.name}" actualizado a ${nextStatus === 'active' ? 'Activo' : 'Desactivado'}.`
      );
      await Promise.all([loadCenters(), loadKpis()]);
    } else {
      const err = (await res.json()) as { error?: string };
      setFeedback(err.error || 'No se pudo cambiar el estado del centro.');
    }
  }

  async function handleCopyOrGenerateExternalLink(item: BackofficeCenterListItem) {
    let token = item.externalEditToken;
    if (!token) {
      const res = await fetch(`/api/backoffice/centers/${item.id}/token`, { method: 'POST' });
      if (!res.ok) return;
      const data = (await res.json()) as { externalEditToken: string };
      token = data.externalEditToken;
      await loadCenters();
    }
    const url = `${window.location.origin}/actualizar/${token}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(item.id);
      setFeedback(`Enlace externo de "${item.name}" copiado al portapapeles.`);
      setTimeout(() => setCopiedId(null), 2500);
    } catch {
      setFeedback(`Enlace externo: ${url}`);
    }
  }

  if (loadingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-secondary text-sm text-muted-foreground">
        Verificando sesión de Arrels...
      </div>
    );
  }

  const isAllCentersCardActive = statusView === 'all_centers' || statusView.startsWith('center:');
  const isPendingCardActive = statusView === 'rev:pending_review';

  return (
    <div className="min-h-screen bg-muted">
      <BackofficeHeader user={user} activeNav="dashboard" />

      <main className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6">
        {feedback && (
          <div className="flex items-center justify-between rounded-xl border border-border bg-secondary px-4 py-2.5 text-sm text-foreground">
            <span>{feedback}</span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setFeedback(null)}
              className="text-primary"
            >
              Cerrar
            </Button>
          </div>
        )}

        {/* KPI CARDS SUPERIORES + BOTÓN NUEVO CENTRO */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-stretch lg:justify-between">
          <div className="grid flex-1 gap-4 sm:grid-cols-2 lg:max-w-2xl">
            <Button
              type="button"
              variant="outline"
              aria-pressed={isAllCentersCardActive}
              onClick={() => setStatusView('all_centers')}
              className={`h-auto w-full flex-col items-start justify-start gap-3 whitespace-normal rounded-2xl bg-card p-5 text-left transition-all hover:bg-card ${
                isAllCentersCardActive
                  ? 'border-2 border-primary ring-2 ring-primary/15 shadow-sm'
                  : 'border-border hover:border-primary/50'
              }`}
            >
              <span className="text-xs font-semibold text-muted-foreground">
                Todos los centros
              </span>
              <div className="flex w-full flex-col gap-2">
                <span className="tabular-nums text-3xl font-bold leading-none tracking-tight text-foreground">
                  {centerStats.total}
                </span>
              </div>
            </Button>

            <Button
              type="button"
              variant="outline"
              aria-pressed={isPendingCardActive}
              onClick={() => setStatusView('rev:pending_review')}
              className={`h-auto w-full flex-col items-start justify-start gap-3 whitespace-normal rounded-2xl bg-card p-5 text-left transition-all hover:bg-card ${
                isPendingCardActive
                  ? 'border-2 border-primary ring-2 ring-primary/15 shadow-sm'
                  : 'border-border hover:border-primary/50'
              }`}
            >
              <span className="text-xs font-semibold text-muted-foreground">
                Pendientes de revisión
              </span>
              <div className="flex w-full flex-col gap-2">
                <span className="tabular-nums text-3xl font-bold leading-none tracking-tight text-foreground">
                  {pendingStats.total}
                </span>
              </div>
            </Button>
          </div>

          <div className="flex items-start lg:justify-end">
            <Button asChild size="lg">
              <Link href="/backoffice/centers/new">
                <Plus className="h-4 w-4" />
                Nuevo centro
              </Link>
            </Button>
          </div>
        </div>

        {/* BARRA UNIFICADA DE FILTROS */}
        <Card>
          <CardContent className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="relative lg:col-span-2">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar centro por nombre o calle..."
                className="pl-9"
              />
            </div>

            <Select value={statusView} onValueChange={(v) => setStatusView(v as StatusView)}>
              <SelectTrigger aria-label="Filtrar por estado">
                <SelectValue placeholder="Estado" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectLabel>Centros</SelectLabel>
                  <SelectItem value="all_centers">Todos los centros</SelectItem>
                  <SelectItem value="center:active">Publicados (activos)</SelectItem>
                  <SelectItem value="center:inactive">Desactivados</SelectItem>
                  <SelectItem value="center:draft_only">Solo borrador</SelectItem>
                </SelectGroup>
                <SelectSeparator />
                <SelectGroup>
                  <SelectLabel>Revisiones</SelectLabel>
                  <SelectItem value="rev:pending_review">
                    Pendiente de revisión ({pendingStats.total})
                  </SelectItem>
                  <SelectItem value="rev:draft">Borrador</SelectItem>
                  <SelectItem value="rev:approved">Aprobada</SelectItem>
                  <SelectItem value="rev:rejected">Rechazada</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>

            <Select value={districtFilter} onValueChange={setDistrictFilter}>
              <SelectTrigger aria-label="Filtrar por distrito">
                <SelectValue placeholder="Todos los distritos" />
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

            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger aria-label="Filtrar por categoría">
                <SelectValue placeholder="Todos los servicios" />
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

        {/* LISTADO DE REVISIONES (ORDENADO POR MAYOR DIFF) */}
        {isRevisionView && activeRevisionStatus && (
          <section className="space-y-3">
            {loadingRevisions ? (
              <Card>
                <CardContent className="p-8 text-center text-sm text-muted-foreground">
                  Cargando cola de revisiones...
                </CardContent>
              </Card>
            ) : filteredRevisions.length === 0 ? (
              <Card>
                <CardContent className="p-8 text-center text-sm text-muted-foreground">
                  No hay revisiones en estado &ldquo;{REVISION_STATUS_LABELS[activeRevisionStatus]}&rdquo;
                  con los filtros seleccionados.
                </CardContent>
              </Card>
            ) : (
              <Card className="overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>Centro</TableHead>
                      <TableHead>Diff / Cambios</TableHead>
                      <TableHead>Origen</TableHead>
                      <TableHead>Distrito</TableHead>
                      <TableHead>Fecha</TableHead>
                      <TableHead className="text-right">Acciones</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredRevisions.map((rev, idx) => {
                      const needsScheduleReview = rev.payload.center.services.some(
                        (s) => s.schedule?.needsScheduleReview
                      );
                      return (
                        <TableRow key={rev.id}>
                          <TableCell className="min-w-[240px]">
                            <div className="flex items-center gap-2">
                              <span className="tabular-nums text-xs font-bold text-muted-foreground">
                                #{idx + 1}
                              </span>
                              <Link
                                href={`/backoffice/reviews/${rev.id}`}
                                className="font-editorial text-sm font-bold text-foreground hover:text-primary hover:underline"
                              >
                                {rev.payload.center.name}
                              </Link>
                            </div>
                            <div className="mt-0.5 text-xs text-muted-foreground">
                              {rev.payload.center.address || 'Sin dirección'}
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge className="tabular-nums">Diff: {rev.diffScore} pts</Badge>
                              {rev.isNewCenter && (
                                <Badge className="bg-arrels-info text-white">Alta nueva</Badge>
                              )}
                              {needsScheduleReview && (
                                <Badge className="bg-amber-100 text-arrels-warning">
                                  Revisar horario
                                </Badge>
                              )}
                            </div>
                            {rev.diffs.length > 0 && (
                              <div className="mt-1.5 flex flex-wrap gap-1">
                                {rev.diffs.slice(0, 3).map((d, i) => (
                                  <Badge
                                    key={`${d.path}-${i}`}
                                    variant="outline"
                                    className="rounded-md bg-muted text-[10px] font-normal"
                                  >
                                    {d.label} (+{d.weight})
                                  </Badge>
                                ))}
                                {rev.diffs.length > 3 && (
                                  <span className="text-[11px] font-medium text-primary">
                                    +{rev.diffs.length - 3} más
                                  </span>
                                )}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            <Badge variant="secondary">{SOURCE_LABELS[rev.source]}</Badge>
                            <div className="mt-1 text-xs text-muted-foreground">
                              {rev.createdBy}
                            </div>
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-xs text-foreground">
                            {getDistrictName(rev.payload.center.district)}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                            {new Date(rev.createdAt).toLocaleDateString('es-ES')}
                          </TableCell>
                          <TableCell className="text-right">
                            <Button asChild size="sm">
                              <Link href={`/backoffice/reviews/${rev.id}`}>
                                {rev.status === 'pending_review' || rev.status === 'draft'
                                  ? 'Revisar'
                                  : 'Ver'}
                              </Link>
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </Card>
            )}
          </section>
        )}

        {/* TABLA DE CENTROS */}
        {!isRevisionView && (
          <section className="space-y-4">
            {loadingCenters ? (
              <Card>
                <CardContent className="p-8 text-center text-sm text-muted-foreground">
                  Cargando centros...
                </CardContent>
              </Card>
            ) : centers.length === 0 ? (
              <Card>
                <CardContent className="p-8 text-center text-sm text-muted-foreground">
                  No se encontraron centros con estos criterios.
                </CardContent>
              </Card>
            ) : (
              <Card className="overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>Centro</TableHead>
                      <TableHead>Estado / Bloque</TableHead>
                      <TableHead>Distrito</TableHead>
                      <TableHead>Servicios</TableHead>
                      <TableHead>Última revisión</TableHead>
                      <TableHead className="text-right">Acciones</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {centers.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell className="min-w-[240px]">
                          <Link
                            href={`/backoffice/centers/${item.id}`}
                            className="font-editorial text-sm font-bold text-foreground hover:text-primary hover:underline"
                          >
                            {item.name}
                          </Link>
                          <div className="mt-0.5 text-xs text-muted-foreground">
                            {item.address || 'Sin dirección'}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge
                              variant={
                                item.status === 'active'
                                  ? 'success'
                                  : item.status === 'inactive'
                                    ? 'outline'
                                    : 'secondary'
                              }
                            >
                              {item.status === 'active'
                                ? 'Publicado'
                                : item.status === 'inactive'
                                  ? 'Desactivado'
                                  : 'Borrador'}
                            </Badge>
                            {item.socialServicesBlock !== 'none' && (
                              <Badge className="bg-arrels-info text-white">
                                {item.socialServicesBlock}
                              </Badge>
                            )}
                            {item.pendingRevisionCount > 0 && (
                              <Link
                                href={`/backoffice/reviews/${item.latestPendingRevisionId}`}
                                className="whitespace-nowrap rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-semibold text-primary underline"
                              >
                                {item.pendingRevisionCount} pendiente (Diff{' '}
                                {item.maxPendingDiffScore})
                              </Link>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs text-foreground">
                          {getDistrictName(item.district)}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                          <span className="font-semibold text-foreground">
                            {item.directServiceCount}
                          </span>{' '}
                          directos / {item.serviceCount}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                          {item.lastReviewedAt
                            ? new Date(item.lastReviewedAt).toLocaleDateString('es-ES')
                            : 'Pendiente'}
                        </TableCell>
                        <TableCell className="text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                aria-label={`Acciones para ${item.name}`}
                                className="h-8 w-8"
                              >
                                <MoreVertical className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem asChild className="font-semibold">
                                <Link href={`/backoffice/centers/${item.id}`}>Editar</Link>
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onSelect={() => {
                                  void handleCopyOrGenerateExternalLink(item);
                                }}
                              >
                                {copiedId === item.id ? '✓ Enlace copiado' : 'Copiar enlace'}
                              </DropdownMenuItem>
                              {item.hasPublishedVersion && (
                                <>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem
                                    onSelect={() => {
                                      void handleToggleCenterStatus(item);
                                    }}
                                    className={
                                      item.status === 'active'
                                        ? 'text-primary focus:text-primary'
                                        : 'text-arrels-success-dark focus:text-arrels-success-dark'
                                    }
                                  >
                                    {item.status === 'active' ? 'Desactivar' : 'Activar'}
                                  </DropdownMenuItem>
                                </>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Card>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
