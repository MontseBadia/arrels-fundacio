'use client';

import React, { useState } from 'react';
import { Clock, MapPin, Plus, Trash2, X } from 'lucide-react';
import type { Service, ServiceLocation } from '@/backend/catalog/domain/types';
import {
  BARCELONA_DISTRICTS,
  type BarcelonaDistrictId,
} from '@/backend/shared/domain/value-objects/District';
import {
  SERVICE_CATEGORIES,
  type AppointmentPolicy,
  type PetPolicy,
  type ServiceCategory,
  type WomenPolicy,
} from '@/backend/shared/domain/value-objects/Policies';
import { formatSchedule } from '@/backend/shared/domain/value-objects/Schedule';
import { GuideIcon } from '@/components/frontoffice/GuideIcon';
import { AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import {
  APPOINTMENT_POLICY_LABELS,
  CATEGORY_LABELS,
  PET_POLICY_LABELS,
  WOMEN_POLICY_LABELS,
} from '@/lib/i18n/translations';
import { ScheduleEditor } from './ScheduleEditor';

interface ServiceEditorCardProps {
  service: Service;
  index: number;
  mode: 'backoffice' | 'external';
  onChange: (next: Service) => void;
  onRemove: () => void;
}

function triState(v: boolean | null | undefined): 'yes' | 'no' | 'unknown' {
  return v === true ? 'yes' : v === false ? 'no' : 'unknown';
}

function fromTriState(v: string): boolean | null {
  return v === 'yes' ? true : v === 'no' ? false : null;
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h4 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{children}</h4>;
}

function YesNoField({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: boolean | null | undefined;
  onChange: (v: boolean | null) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label id={id}>{label}</Label>
      <ToggleGroup
        type="single"
        variant="outline"
        size="sm"
        aria-labelledby={id}
        value={triState(value)}
        onValueChange={(v) => v && onChange(fromTriState(v))}
        className="justify-start"
      >
        <ToggleGroupItem value="yes" className="data-[state=on]:border-primary data-[state=on]:bg-arrels-soft data-[state=on]:text-primary">Sí</ToggleGroupItem>
        <ToggleGroupItem value="no" className="data-[state=on]:border-primary data-[state=on]:bg-arrels-soft data-[state=on]:text-primary">No</ToggleGroupItem>
        <ToggleGroupItem value="unknown" className="data-[state=on]:border-primary data-[state=on]:bg-arrels-soft data-[state=on]:text-primary">No se sabe</ToggleGroupItem>
      </ToggleGroup>
    </div>
  );
}

/** Un servicio del centro como elemento de acordeón (debe ir dentro de <Accordion>). */
export function ServiceEditorCard({ service, index, mode, onChange, onRemove }: ServiceEditorCardProps) {
  const [confirmRemove, setConfirmRemove] = useState(false);
  const locations = service.locations ?? [];
  const idp = `srv-${index}`;
  const inactive = service.status === 'inactive';
  const referral = service.accessType === 'referral_required';

  function patch(p: Partial<Service>) {
    onChange({ ...service, ...p });
  }

  function addLocation() {
    const next: ServiceLocation = {
      label: `Parada ${locations.length + 1}`,
      address: '',
      district: 'ciutat-vella',
      publicTransport: '',
      notes: '',
    };
    patch({ locations: [...locations, next] });
  }

  function updateLocation(locIdx: number, p: Partial<ServiceLocation>) {
    patch({ locations: locations.map((loc, i) => (i === locIdx ? { ...loc, ...p } : loc)) });
  }

  function removeLocation(locIdx: number) {
    const next = locations.filter((_, i) => i !== locIdx);
    patch({ locations: next.length > 0 ? next : undefined });
  }

  return (
    <AccordionItem
      value={service.id}
      className={`rounded-md border border-border bg-card ${inactive ? 'bg-muted/60' : ''}`}
    >
      <AccordionTrigger className="gap-3 px-4 py-3 font-sans hover:no-underline">
        <div className="flex min-w-0 flex-1 items-center gap-3 text-left">
          <GuideIcon kind={service.category} size={30} tone={inactive ? 'ink' : 'brand'} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-semibold text-foreground">
                {service.name || CATEGORY_LABELS.es[service.category]}
              </span>
              {service.name && (
                <span className="text-xs font-normal text-muted-foreground">
                  {CATEGORY_LABELS.es[service.category]}
                </span>
              )}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              {inactive && <Badge variant="outline">Inactivo</Badge>}
              {referral && <Badge variant="warning">Solo derivación</Badge>}
              {service.schedule?.needsScheduleReview && (
                <Badge variant="warning">Horario por confirmar</Badge>
              )}
              <span className="flex items-center gap-1 text-xs font-normal text-muted-foreground">
                <Clock className="h-3 w-3" />
                <span className="line-clamp-1">{formatSchedule(service.schedule, 'es')}</span>
              </span>
            </div>
          </div>
        </div>
      </AccordionTrigger>

      <AccordionContent className="space-y-6 border-t border-border px-4 pb-5 pt-5">
        {/* Qué es */}
        <section className="space-y-3">
          <SectionTitle>Servicio</SectionTitle>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor={`${idp}-category`}>Categoría</Label>
              <Select value={service.category} onValueChange={(v) => patch({ category: v as ServiceCategory })}>
                <SelectTrigger id={`${idp}-category`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SERVICE_CATEGORIES.map((cat) => (
                    <SelectItem key={cat} value={cat}>
                      {CATEGORY_LABELS.es[cat]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${idp}-name`}>Nombre propio (opcional)</Label>
              <Input
                id={`${idp}-name`}
                value={service.name ?? ''}
                onChange={(e) => patch({ name: e.target.value || undefined })}
                placeholder="Ej: Comedor de mediodía, Unidad móvil…"
              />
            </div>
            <div className="space-y-1.5 md:col-span-2">
              <Label htmlFor={`${idp}-subs`}>Qué incluye</Label>
              <Input
                id={`${idp}-subs`}
                value={(service.subServices ?? []).join(', ')}
                onChange={(e) =>
                  patch({
                    subServices: e.target.value
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean),
                  })
                }
                placeholder="Separado por comas. Ej: Desayuno, Comida, Duchas"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>¿Cómo se accede?</Label>
            <RadioGroup
              value={service.accessType}
              onValueChange={(v) => patch({ accessType: v as Service['accessType'] })}
              className="grid gap-2 sm:grid-cols-2"
            >
              <Label
                htmlFor={`${idp}-direct`}
                className="flex cursor-pointer items-start gap-3 rounded-md border border-border p-3 font-normal has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-arrels-soft"
              >
                <RadioGroupItem id={`${idp}-direct`} value="direct_access" className="mt-0.5" />
                <span>
                  <span className="block text-sm font-semibold text-foreground">Acceso directo</span>
                  <span className="text-xs text-muted-foreground">Aparece en la guía y en el PDF</span>
                </span>
              </Label>
              <Label
                htmlFor={`${idp}-referral`}
                className="flex cursor-pointer items-start gap-3 rounded-md border border-border p-3 font-normal has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-arrels-soft"
              >
                <RadioGroupItem id={`${idp}-referral`} value="referral_required" className="mt-0.5" />
                <span>
                  <span className="block text-sm font-semibold text-foreground">Solo con derivación</span>
                  <span className="text-xs text-muted-foreground">Uso interno, no se publica</span>
                </span>
              </Label>
            </RadioGroup>
          </div>
        </section>

        <Separator />

        {/* Cuándo */}
        <section className="space-y-3">
          <SectionTitle>Horario</SectionTitle>
          <ScheduleEditor
            idPrefix={idp}
            value={service.schedule}
            onChange={(schedule) => patch({ schedule })}
            showInternalReviewFlag={mode === 'backoffice'}
          />
        </section>

        <Separator />

        {/* Condiciones */}
        <section className="space-y-3">
          <SectionTitle>Condiciones</SectionTitle>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor={`${idp}-appt`}>Cita previa</Label>
              <Select
                value={service.appointmentPolicy}
                onValueChange={(v) => patch({ appointmentPolicy: v as AppointmentPolicy })}
              >
                <SelectTrigger id={`${idp}-appt`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(APPOINTMENT_POLICY_LABELS.es) as AppointmentPolicy[]).map((key) => (
                    <SelectItem key={key} value={key}>
                      {APPOINTMENT_POLICY_LABELS.es[key]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                aria-label="Notas sobre la cita previa"
                value={service.appointmentNotes ?? ''}
                onChange={(e) => patch({ appointmentNotes: e.target.value || undefined })}
                placeholder="Cómo pedir cita…"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${idp}-women`}>Mujeres</Label>
              <Select value={service.womenPolicy} onValueChange={(v) => patch({ womenPolicy: v as WomenPolicy })}>
                <SelectTrigger id={`${idp}-women`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(WOMEN_POLICY_LABELS.es) as WomenPolicy[]).map((key) => (
                    <SelectItem key={key} value={key}>
                      {WOMEN_POLICY_LABELS.es[key]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                aria-label="Notas sobre mujeres"
                value={service.womenNotes ?? ''}
                onChange={(e) => patch({ womenNotes: e.target.value || undefined })}
                placeholder="Horario o espacio propio…"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${idp}-pets`}>Mascotas</Label>
              <Select value={service.petPolicy} onValueChange={(v) => patch({ petPolicy: v as PetPolicy })}>
                <SelectTrigger id={`${idp}-pets`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(PET_POLICY_LABELS.es) as PetPolicy[]).map((key) => (
                    <SelectItem key={key} value={key}>
                      {PET_POLICY_LABELS.es[key]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                aria-label="Notas sobre mascotas"
                value={service.petNotes ?? ''}
                onChange={(e) => patch({ petNotes: e.target.value || undefined })}
                placeholder="Tamaño, zona habilitada…"
              />
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <YesNoField
              id={`${idp}-waiting`}
              label="¿Hay lista de espera?"
              value={service.waitingList}
              onChange={(v) => patch({ waitingList: v })}
            />
            <YesNoField
              id={`${idp}-health`}
              label="¿Pide tarjeta sanitaria?"
              value={service.healthCardRequired}
              onChange={(v) => patch({ healthCardRequired: v })}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={`${idp}-notes`}>Requisitos y observaciones públicas</Label>
            <Input
              id={`${idp}-notes`}
              value={service.publicNotes ?? ''}
              onChange={(e) => patch({ publicNotes: e.target.value || undefined })}
              placeholder="Documentación, plazas, observaciones…"
            />
          </div>
        </section>

        <Separator />

        {/* Dónde (itinerante) */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <SectionTitle>Otras ubicaciones</SectionTitle>
              <p className="mt-1 text-xs text-muted-foreground">
                Solo para servicios móviles o que se prestan en varios puntos.
              </p>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={addLocation}>
              <Plus className="h-3.5 w-3.5" />
              Añadir ubicación
            </Button>
          </div>
          {locations.length > 0 && (
            <ul className="space-y-2">
              {locations.map((loc, locIdx) => (
                <li
                  key={locIdx}
                  className="grid gap-2 rounded-md border border-border bg-muted/50 p-3 md:grid-cols-[1fr_1.5fr_1fr_1fr_auto]"
                >
                  <Input
                    aria-label="Etiqueta"
                    value={loc.label ?? ''}
                    onChange={(e) => updateLocation(locIdx, { label: e.target.value || undefined })}
                    placeholder="Etiqueta (ej. Martes)"
                  />
                  <div className="relative">
                    <MapPin className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      aria-label="Dirección"
                      value={loc.address}
                      onChange={(e) => updateLocation(locIdx, { address: e.target.value })}
                      placeholder="Dirección *"
                      className="pl-8"
                    />
                  </div>
                  <Select
                    value={loc.district ?? 'ciutat-vella'}
                    onValueChange={(v) => updateLocation(locIdx, { district: v as BarcelonaDistrictId })}
                  >
                    <SelectTrigger aria-label="Distrito">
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
                  <Input
                    aria-label="Transporte"
                    value={loc.publicTransport ?? ''}
                    onChange={(e) => updateLocation(locIdx, { publicTransport: e.target.value || undefined })}
                    placeholder="Metro / Bus"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => removeLocation(locIdx)}
                    aria-label="Quitar ubicación"
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <Separator />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Switch
              id={`${idp}-active`}
              checked={!inactive}
              onCheckedChange={(checked) => patch({ status: checked ? 'active' : 'inactive' })}
            />
            <Label htmlFor={`${idp}-active`} className="cursor-pointer">
              {inactive ? 'Servicio cerrado temporalmente' : 'Servicio activo'}
            </Label>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setConfirmRemove(true)}
            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Eliminar servicio
          </Button>
        </div>

        <AlertDialog open={confirmRemove} onOpenChange={setConfirmRemove}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>¿Eliminar este servicio?</AlertDialogTitle>
              <AlertDialogDescription>
                Se quitará «{service.name || CATEGORY_LABELS.es[service.category]}» de la ficha. Si solo está
                cerrado por un tiempo, es mejor desactivarlo para conservar sus datos.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction
                onClick={onRemove}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                Eliminar
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </AccordionContent>
    </AccordionItem>
  );
}
