'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useState } from 'react';
import { toast } from 'sonner';
import { Inbox, Link2, MoreHorizontal, Pencil, Power, PowerOff } from 'lucide-react';
import type { BackofficeCenterListItem } from '@/backend/catalog/application/backoffice/ListCentersUseCase';
import { getDistrictName } from '@/backend/shared/domain/value-objects/District';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  CENTER_STATUS_LABELS,
  CENTER_STATUS_VARIANT,
  formatRelative,
  isStale,
} from '@/lib/backoffice/labels';
import { useBackoffice } from './BackofficeContext';
import { copyExternalLink } from './external-link';

interface CentersTableProps {
  centers: BackofficeCenterListItem[];
  onChanged: () => Promise<void> | void;
  compact?: boolean;
}

export function CentersTable({ centers, onChanged, compact = false }: CentersTableProps) {
  const router = useRouter();
  const { apiFetch } = useBackoffice();
  const [toToggle, setToToggle] = useState<BackofficeCenterListItem | null>(null);

  async function confirmToggle() {
    const item = toToggle;
    if (!item) return;
    setToToggle(null);
    const nextStatus = item.status === 'active' ? 'inactive' : 'active';
    const res = await apiFetch(`/api/backoffice/centers/${item.id}/status`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      toast.success(
        nextStatus === 'active'
          ? `«${item.name}» vuelve a aparecer en la guía`
          : `«${item.name}» se ha retirado de la guía`
      );
      await onChanged();
    } else {
      const err = (await res.json()) as { error?: string };
      toast.error(err.error || 'No se pudo cambiar el estado del centro');
    }
  }

  async function handleCopyLink(item: BackofficeCenterListItem) {
    const created = await copyExternalLink(apiFetch, item.id, item.externalEditToken);
    if (created) await onChanged();
  }

  return (
    <>
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Centro</TableHead>
            <TableHead>Estado</TableHead>
            {!compact && <TableHead>Servicios</TableHead>}
            <TableHead className="whitespace-nowrap">Última verificación</TableHead>
            <TableHead className="w-10">
              <span className="sr-only">Acciones</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {centers.map((item) => {
            const href = `/backoffice/centers/${item.id}`;
            const stale = item.status === 'active' && isStale(item.lastReviewedAt);
            return (
              <TableRow key={item.id} className="cursor-pointer" onClick={() => router.push(href)}>
                <TableCell className="min-w-[220px] py-3">
                  <Link
                    href={href}
                    onClick={(e) => e.stopPropagation()}
                    className="font-semibold text-foreground hover:text-primary hover:underline"
                  >
                    {item.name}
                  </Link>
                  <div className="mt-0.5 text-xs text-muted-foreground">
                    {item.address || 'Sin dirección'} · {getDistrictName(item.district)}
                  </div>
                </TableCell>
                <TableCell className="py-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant={CENTER_STATUS_VARIANT[item.status]}>
                      {CENTER_STATUS_LABELS[item.status]}
                    </Badge>
                    {item.socialServicesBlock !== 'none' && (
                      <Badge variant="info">{item.socialServicesBlock}</Badge>
                    )}
                    {item.pendingRevisionCount > 0 && item.latestPendingRevisionId && (
                      <Badge asChild variant="warning">
                        <Link
                          href={`/backoffice/reviews/${item.latestPendingRevisionId}`}
                          onClick={(e) => e.stopPropagation()}
                          className="hover:underline"
                        >
                          <Inbox className="h-3 w-3" />
                          {item.pendingRevisionCount === 1
                            ? '1 cambio pendiente'
                            : `${item.pendingRevisionCount} cambios pendientes`}
                        </Link>
                      </Badge>
                    )}
                  </div>
                </TableCell>
                {!compact && (
                  <TableCell className="whitespace-nowrap py-3 text-xs text-muted-foreground">
                    <span className="font-semibold text-foreground">{item.directServiceCount}</span>{' '}
                    en la guía
                    {item.serviceCount > item.directServiceCount && (
                      <> · {item.serviceCount - item.directServiceCount} solo derivación</>
                    )}
                  </TableCell>
                )}
                <TableCell className="whitespace-nowrap py-3 text-xs">
                  <span className={stale ? 'font-semibold text-arrels-warning' : 'text-muted-foreground'}>
                    {formatRelative(item.lastReviewedAt)}
                  </span>
                </TableCell>
                <TableCell className="py-3 text-right" onClick={(e) => e.stopPropagation()}>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Acciones para ${item.name}`}
                        className="h-8 w-8"
                      >
                        <MoreHorizontal className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem asChild>
                        <Link href={href}>
                          <Pencil />
                          Editar ficha
                        </Link>
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => void handleCopyLink(item)}>
                        <Link2 />
                        Copiar enlace para la entidad
                      </DropdownMenuItem>
                      {item.hasPublishedVersion && (
                        <>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem onSelect={() => setToToggle(item)}>
                            {item.status === 'active' ? <PowerOff /> : <Power />}
                            {item.status === 'active' ? 'Retirar de la guía' : 'Volver a publicar'}
                          </DropdownMenuItem>
                        </>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>

      <AlertDialog open={Boolean(toToggle)} onOpenChange={(open) => !open && setToToggle(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {toToggle?.status === 'active'
                ? `¿Retirar «${toToggle?.name}» de la guía?`
                : `¿Volver a publicar «${toToggle?.name}»?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {toToggle?.status === 'active'
                ? 'Dejará de aparecer en la guía digital y en los PDF. Sus datos e histórico se conservan y puedes reactivarlo cuando quieras.'
                : 'Volverá a aparecer en la guía digital y en los PDF con su última versión publicada.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => void confirmToggle()}>
              {toToggle?.status === 'active' ? 'Retirar de la guía' : 'Publicar'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
