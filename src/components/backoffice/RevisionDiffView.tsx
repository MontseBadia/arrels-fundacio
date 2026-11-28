'use client';

import React, { useState } from 'react';
import { CheckCircle2, Loader2, Pencil, XCircle } from 'lucide-react';
import type { Center, FieldDiff, Revision } from '@/backend/catalog/domain/types';
import {
  BARCELONA_DISTRICTS,
  getDistrictName,
  type BarcelonaDistrictId,
} from '@/backend/shared/domain/value-objects/District';
import { formatSchedule } from '@/backend/shared/domain/value-objects/Schedule';
import { GuideIcon } from '@/components/frontoffice/GuideIcon';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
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
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import {
  CENTER_STATUS_LABELS,
  formatDateTime,
  REVISION_STATUS_LABELS,
  SOURCE_LABELS,
} from '@/lib/backoffice/labels';
import { CATEGORY_LABELS } from '@/lib/i18n/translations';
import { ScheduleEditor } from './ScheduleEditor';

interface RevisionDiffViewProps {
  revision: Revision;
  publishedCenter: Center | null;
  onSaveEdit: (updatedCenter: Center, reviewNote: string) => Promise<boolean>;
  onApprove: (reviewNote: string) => Promise<void>;
  onReject: (reviewNote: string) => Promise<void>;
  busy?: boolean;
}

const CHANGE_BADGE: Record<FieldDiff['changeType'], { label: string; variant: 'success' | 'closed' | 'warning' }> = {
  added: { label: 'Nuevo', variant: 'success' },
  removed: { label: 'Eliminado', variant: 'closed' },
  modified: { label: 'Cambiado', variant: 'warning' },
};

function formatDiffValue(val: unknown): string {
  if (val === undefined || val === null || val === '') return '—';
  if (typeof val === 'boolean') return val ? 'Sí' : 'No';
  if (typeof val === 'string' || typeof val === 'number') return String(val);
  if (Array.isArray(val)) return val.map(formatDiffValue).join(', ');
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
  const [draft, setDraft] = useState<Center>(revision.payload.center);
  const [reviewNote, setReviewNote] = useState<string>(revision.reviewNote ?? '');
  const [editOpen, setEditOpen] = useState(false);
  const [confirmReject, setConfirmReject] = useState(false);
  const [lastAction, setLastAction] = useState<'approve' | 'reject' | 'save' | null>(null);

  const isResolved = revision.status === 'approved' || revision.status === 'rejected';
  const changedPaths = new Set(revision.diffs.map((d) => d.path));

  function openEditor() {
    setDraft(proposedCenter);
    setEditOpen(true);
  }

  async function saveEdit() {
    setLastAction('save');
    const ok = await onSaveEdit(draft, reviewNote);
    if (ok) {
      setProposedCenter(draft);
      setEditOpen(false);
    }
  }

  const spinner = (action: typeof lastAction) =>
    busy && lastAction === action ? <Loader2 className="h-4 w-4 animate-spin" /> : null;

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="min-w-0 space-y-6">
        {isResolved && (
          <Alert variant={revision.status === 'approved' ? 'success' : 'default'}>
            {revision.status === 'approved' ? (
              <CheckCircle2 className="h-4 w-4" />
            ) : (
              <XCircle className="h-4 w-4" />
            )}
            <AlertTitle>Propuesta {REVISION_STATUS_LABELS[revision.status].toLowerCase()}</AlertTitle>
            <AlertDescription>
              {revision.reviewedBy ? `Por ${revision.reviewedBy}` : ''}
              {revision.reviewedAt ? ` el ${formatDateTime(revision.reviewedAt)}` : ''}
              {revision.reviewNote ? ` · «${revision.reviewNote}»` : ''}
            </AlertDescription>
          </Alert>
        )}

        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle>Qué cambia</CardTitle>
            <CardDescription>
              {revision.isNewCenter
                ? 'Es un centro nuevo: no hay versión publicada con la que comparar.'
                : revision.diffs.length === 0
                  ? 'No hay diferencias con la versión publicada.'
                  : `${revision.diffs.length} ${revision.diffs.length === 1 ? 'cambio' : 'cambios'} respecto a lo que hay publicado.`}
            </CardDescription>
          </CardHeader>
          {revision.diffs.length > 0 && (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Campo</TableHead>
                  <TableHead>Ahora</TableHead>
                  <TableHead>Propuesta</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {revision.diffs.map((diff, idx) => {
                  const badge = CHANGE_BADGE[diff.changeType];
                  return (
                    <TableRow key={`${diff.path}-${idx}`}>
                      <TableCell className="min-w-[160px] align-top">
                        <div className="font-medium text-foreground">{diff.label}</div>
                        <Badge variant={badge.variant} className="mt-1">
                          {badge.label}
                        </Badge>
                      </TableCell>
                      <TableCell className="max-w-[260px] align-top text-xs text-muted-foreground">
                        <span className={diff.changeType === 'added' ? '' : 'line-through decoration-primary/40'}>
                          {diff.changeType === 'added' ? '—' : formatDiffValue(diff.before)}
                        </span>
                      </TableCell>
                      <TableCell className="max-w-[260px] align-top text-xs font-medium text-foreground">
                        {diff.changeType === 'removed' ? '—' : formatDiffValue(diff.after)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </Card>

        <div className={`grid gap-4 ${publishedCenter ? 'xl:grid-cols-2' : ''}`}>
          {publishedCenter && (
            <CenterColumn
              title="Publicado ahora"
              description="Lo que ve la gente hoy"
              center={publishedCenter}
              changedPaths={changedPaths}
            />
          )}
          <CenterColumn
            title={publishedCenter ? 'Propuesta' : 'Ficha propuesta'}
            description={publishedCenter ? 'Cómo quedará al aprobar' : 'Así se publicará al aprobar'}
            center={proposedCenter}
            changedPaths={changedPaths}
            highlight
          />
        </div>
      </div>

      <aside aria-label="Decisión" className="lg:sticky lg:top-20">
        <Card>
          <CardHeader>
            <CardTitle>{isResolved ? 'Detalles' : 'Decisión'}</CardTitle>
            <CardDescription>
              Enviada por <strong className="text-foreground">{revision.createdBy}</strong>
              <br />
              {SOURCE_LABELS[revision.source]} · {formatDateTime(revision.createdAt)}
            </CardDescription>
          </CardHeader>
          {!isResolved && (
            <>
              <CardContent className="space-y-1.5">
                <Label htmlFor="review-note">Nota de revisión</Label>
                <Textarea
                  id="review-note"
                  rows={3}
                  value={reviewNote}
                  onChange={(e) => setReviewNote(e.target.value)}
                  placeholder="Ej: Confirmado por teléfono. Si la rechazas, explica el motivo."
                />
                <p className="text-xs text-muted-foreground">Opcional. Queda en el histórico.</p>
              </CardContent>
              <CardFooter className="flex-col items-stretch gap-2">
                <Button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setLastAction('approve');
                    void onApprove(reviewNote);
                  }}
                >
                  {spinner('approve') ?? <CheckCircle2 className="h-4 w-4" />}
                  Aprobar y publicar
                </Button>
                <Button type="button" variant="outline" disabled={busy} onClick={openEditor}>
                  <Pencil className="h-4 w-4" />
                  Corregir antes de aprobar
                </Button>
                <Separator className="my-1" />
                <Button
                  type="button"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => setConfirmReject(true)}
                  className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                >
                  {spinner('reject') ?? <XCircle className="h-4 w-4" />}
                  Rechazar
                </Button>
              </CardFooter>
            </>
          )}
        </Card>
      </aside>

      <Sheet open={editOpen} onOpenChange={setEditOpen}>
        <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-xl">
          <SheetHeader className="border-b border-border p-6 text-left">
            <SheetTitle>Corregir la propuesta</SheetTitle>
            <SheetDescription>
              Ajusta los datos o estructura los horarios. Los cambios se guardan en la propuesta, no se publican todavía.
            </SheetDescription>
          </SheetHeader>
          <ScrollArea className="flex-1">
            <div className="space-y-6 p-6">
              <div className="grid gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="edit-name">Nombre</Label>
                  <Input id="edit-name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-address">Dirección</Label>
                  <Input
                    id="edit-address"
                    value={draft.address}
                    onChange={(e) => setDraft({ ...draft, address: e.target.value })}
                  />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="edit-district">Distrito</Label>
                    <Select
                      value={draft.district}
                      onValueChange={(v) => setDraft({ ...draft, district: v as BarcelonaDistrictId })}
                    >
                      <SelectTrigger id="edit-district">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {BARCELONA_DISTRICTS.map((d) => (
                          <SelectItem key={d.id} value={d.id}>
                            {d.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="edit-phone">Teléfono</Label>
                    <Input
                      id="edit-phone"
                      type="tel"
                      value={draft.publicPhone ?? ''}
                      onChange={(e) => setDraft({ ...draft, publicPhone: e.target.value || undefined })}
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-transport">Cómo llegar</Label>
                  <Input
                    id="edit-transport"
                    value={draft.publicTransport ?? ''}
                    onChange={(e) => setDraft({ ...draft, publicTransport: e.target.value || undefined })}
                  />
                </div>
              </div>

              {draft.services.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Horarios</h3>
                  <Accordion type="multiple" className="space-y-2">
                    {draft.services.map((srv, idx) => (
                      <AccordionItem key={srv.id} value={srv.id} className="rounded-md border border-border">
                        <AccordionTrigger className="gap-3 px-3 py-2.5 font-sans hover:no-underline">
                          <span className="flex min-w-0 flex-1 items-center gap-2 text-left">
                            <GuideIcon kind={srv.category} size={24} />
                            <span className="min-w-0">
                              <span className="block font-semibold">{srv.name || CATEGORY_LABELS.es[srv.category]}</span>
                              <span className="line-clamp-1 text-xs font-normal text-muted-foreground">
                                {formatSchedule(srv.schedule, 'es')}
                              </span>
                            </span>
                          </span>
                        </AccordionTrigger>
                        <AccordionContent className="border-t border-border px-3 pt-4">
                          <ScheduleEditor
                            idPrefix={`edit-${idx}`}
                            value={srv.schedule}
                            onChange={(schedule) =>
                              setDraft((prev) => ({
                                ...prev,
                                services: prev.services.map((s, i) => (i === idx ? { ...s, schedule } : s)),
                              }))
                            }
                          />
                        </AccordionContent>
                      </AccordionItem>
                    ))}
                  </Accordion>
                </div>
              )}
            </div>
          </ScrollArea>
          <SheetFooter className="border-t border-border p-4">
            <Button type="button" variant="outline" onClick={() => setEditOpen(false)}>
              Cancelar
            </Button>
            <Button type="button" disabled={busy} onClick={() => void saveEdit()}>
              {spinner('save')}
              Guardar correcciones
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <AlertDialog open={confirmReject} onOpenChange={setConfirmReject}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Rechazar esta propuesta?</AlertDialogTitle>
            <AlertDialogDescription>
              La ficha publicada no cambiará. {reviewNote.trim()
                ? 'Se guardará tu nota como motivo.'
                : 'Te recomendamos escribir el motivo en la nota de revisión.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                setLastAction('reject');
                void onReject(reviewNote);
              }}
            >
              Rechazar propuesta
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function Field({ label, value, changed, highlight }: { label: string; value: React.ReactNode; changed: boolean; highlight: boolean }) {
  return (
    <div
      className={`grid grid-cols-[110px_1fr] gap-2 rounded-sm px-2 py-1.5 text-xs ${
        changed ? (highlight ? 'bg-[#FFF4E5] ring-1 ring-arrels-warning/30' : 'bg-muted') : ''
      }`}
    >
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-foreground">{value || '—'}</dd>
    </div>
  );
}

function CenterColumn({
  title,
  description,
  center,
  changedPaths,
  highlight = false,
}: {
  title: string;
  description: string;
  center: Center | null;
  changedPaths: Set<string>;
  highlight?: boolean;
}) {
  const changed = (path: string) => changedPaths.has(path);
  return (
    <Card className={highlight ? 'border-primary/30' : ''}>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        {!center ? (
          <p className="rounded-md border border-dashed border-border py-8 text-center text-xs text-muted-foreground">
            No hay versión publicada (centro nuevo).
          </p>
        ) : (
          <div className="space-y-4">
            <dl className="space-y-0.5">
              <Field label="Nombre" value={center.name} changed={changed('center.name')} highlight={highlight} />
              <Field label="Dirección" value={center.address} changed={changed('center.address')} highlight={highlight} />
              <Field
                label="Distrito"
                value={getDistrictName(center.district)}
                changed={changed('center.district')}
                highlight={highlight}
              />
              <Field
                label="Cómo llegar"
                value={center.publicTransport}
                changed={changed('center.publicTransport')}
                highlight={highlight}
              />
              <Field label="Teléfono" value={center.publicPhone} changed={changed('center.publicPhone')} highlight={highlight} />
              <Field
                label="Estado"
                value={CENTER_STATUS_LABELS[center.status]}
                changed={changed('center.status')}
                highlight={highlight}
              />
            </dl>
            <Separator />
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                Servicios ({center.services.length})
              </h3>
              {center.services.map((srv) => {
                const srvChanged = Array.from(changedPaths).some(
                  (p) => p === `services.${srv.id}` || p.startsWith(`services.${srv.id}.`)
                );
                return (
                  <div
                    key={srv.id}
                    className={`flex gap-2.5 rounded-md border p-2.5 ${
                      srvChanged && highlight ? 'border-arrels-warning/40 bg-[#FFF4E5]' : 'border-border'
                    }`}
                  >
                    <GuideIcon kind={srv.category} size={24} tone={srv.status === 'active' ? 'brand' : 'ink'} />
                    <div className="min-w-0 flex-1 text-xs">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-foreground">
                          {srv.name || CATEGORY_LABELS.es[srv.category]}
                        </span>
                        {srv.accessType === 'referral_required' && <Badge variant="warning">Derivación</Badge>}
                        {srv.status === 'inactive' && <Badge variant="outline">Inactivo</Badge>}
                      </div>
                      <p className="mt-0.5 text-muted-foreground">{formatSchedule(srv.schedule, 'es')}</p>
                      {srv.schedule.exceptionsNote && (
                        <p className="mt-0.5 text-arrels-warning">{srv.schedule.exceptionsNote}</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
