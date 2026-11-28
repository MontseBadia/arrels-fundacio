'use client';

import React from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import type { Service, ServiceLocation } from '@/backend/catalog/domain/types';
import {
  BARCELONA_DISTRICTS,
  type BarcelonaDistrictId,
} from '@/backend/shared/domain/value-objects/District';
import {
  SERVICE_CATEGORIES,
  type AccessType,
  type AppointmentPolicy,
  type PetPolicy,
  type ServiceCategory,
  type ServiceStatus,
  type WomenPolicy,
} from '@/backend/shared/domain/value-objects/Policies';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  APPOINTMENT_POLICY_LABELS,
  CATEGORY_ICONS,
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

export function ServiceEditorCard({
  service,
  index,
  mode,
  onChange,
  onRemove,
}: ServiceEditorCardProps) {
  const locations = service.locations ?? [];

  function addLocation() {
    const nextLoc: ServiceLocation = {
      label: `Parada ${locations.length + 1}`,
      address: '',
      district: 'ciutat-vella',
      publicTransport: '',
      notes: '',
    };
    onChange({ ...service, locations: [...locations, nextLoc] });
  }

  function updateLocation(locIdx: number, patch: Partial<ServiceLocation>) {
    const next = locations.map((loc, i) => (i === locIdx ? { ...loc, ...patch } : loc));
    onChange({ ...service, locations: next });
  }

  function removeLocation(locIdx: number) {
    const next = locations.filter((_, i) => i !== locIdx);
    onChange({ ...service, locations: next.length > 0 ? next : undefined });
  }

  return (
    <Card
      className={
        service.status === 'inactive' ? 'border-arrels-line bg-gray-50 opacity-85' : 'border-border'
      }
    >
      <CardContent className="p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-arrels-line pb-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-lg" aria-hidden="true">
              {CATEGORY_ICONS[service.category]}
            </span>
            <h4 className="font-editorial text-base font-bold text-foreground">
              Servicio #{index + 1}: {CATEGORY_LABELS.es[service.category]}
            </h4>
            <Badge variant={service.status === 'active' ? 'success' : 'outline'}>
              {service.status === 'active' ? 'Activo' : 'Inactivo'}
            </Badge>
            {service.accessType === 'referral_required' && (
              <Badge className="bg-amber-100 text-arrels-warning">
                Solo derivación (no visible en guía directa)
              </Badge>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                onChange({
                  ...service,
                  status: service.status === 'active' ? 'inactive' : 'active',
                })
              }
            >
              {service.status === 'active' ? 'Desactivar servicio' : 'Reactivar servicio'}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onRemove}
              className="border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Eliminar
            </Button>
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          <div className="space-y-1">
            <Label>Categoría</Label>
            <Select
              value={service.category}
              onValueChange={(v) => onChange({ ...service, category: v as ServiceCategory })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SERVICE_CATEGORIES.map((cat) => (
                  <SelectItem key={cat} value={cat}>
                    {CATEGORY_ICONS[cat]} {CATEGORY_LABELS.es[cat]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <Label>Nombre específico (opcional)</Label>
            <Input
              type="text"
              value={service.name ?? ''}
              onChange={(e) => onChange({ ...service, name: e.target.value || undefined })}
              placeholder="Ej: Comedor mediodía, Unidad móvil..."
            />
          </div>

          <div className="space-y-1">
            <Label>Tipo de acceso</Label>
            <Select
              value={service.accessType}
              onValueChange={(v) => onChange({ ...service, accessType: v as AccessType })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="direct_access">Acceso directo (visible en guía)</SelectItem>
                <SelectItem value="referral_required">Derivación obligatoria (solo interno)</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <div className="space-y-1">
            <Label>Sub-servicios (separados por coma)</Label>
            <Input
              type="text"
              value={(service.subServices ?? []).join(', ')}
              onChange={(e) =>
                onChange({
                  ...service,
                  subServices: e.target.value
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean),
                })
              }
              placeholder="Ej: Desayuno, Comida, Duchas, Lavandería"
            />
          </div>

          <div className="space-y-1">
            <Label>Estado del servicio</Label>
            <Select
              value={service.status}
              onValueChange={(v) => onChange({ ...service, status: v as ServiceStatus })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="active">Activo</SelectItem>
                <SelectItem value="inactive">Inactivo / Cerrado temporalmente</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="mt-3">
          <ScheduleEditor
            value={service.schedule}
            onChange={(schedule) => onChange({ ...service, schedule })}
            showInternalReviewFlag={mode === 'backoffice'}
          />
        </div>

        <div className="mt-3 grid gap-3 md:grid-cols-3">
          <div className="space-y-1.5">
            <Label>Cita previa</Label>
            <Select
              value={service.appointmentPolicy}
              onValueChange={(v) =>
                onChange({ ...service, appointmentPolicy: v as AppointmentPolicy })
              }
            >
              <SelectTrigger className="h-8 text-xs">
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
              type="text"
              value={service.appointmentNotes ?? ''}
              onChange={(e) =>
                onChange({ ...service, appointmentNotes: e.target.value || undefined })
              }
              placeholder="Cómo pedir cita / teléfono..."
              className="h-8 text-xs"
            />
          </div>

          <div className="space-y-1.5">
            <Label>Política para mujeres</Label>
            <Select
              value={service.womenPolicy}
              onValueChange={(v) => onChange({ ...service, womenPolicy: v as WomenPolicy })}
            >
              <SelectTrigger className="h-8 text-xs">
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
              type="text"
              value={service.womenNotes ?? ''}
              onChange={(e) => onChange({ ...service, womenNotes: e.target.value || undefined })}
              placeholder="Notas horario/espacio mujeres..."
              className="h-8 text-xs"
            />
          </div>

          <div className="space-y-1.5">
            <Label>Política de mascotas</Label>
            <Select
              value={service.petPolicy}
              onValueChange={(v) => onChange({ ...service, petPolicy: v as PetPolicy })}
            >
              <SelectTrigger className="h-8 text-xs">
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
              type="text"
              value={service.petNotes ?? ''}
              onChange={(e) => onChange({ ...service, petNotes: e.target.value || undefined })}
              placeholder="Notas mascotas..."
              className="h-8 text-xs"
            />
          </div>
        </div>

        <div className="mt-3 grid gap-3 md:grid-cols-3">
          <div className="space-y-1">
            <Label>¿Hay lista de espera?</Label>
            <Select
              value={
                service.waitingList === true
                  ? 'yes'
                  : service.waitingList === false
                    ? 'no'
                    : 'unknown'
              }
              onValueChange={(v) =>
                onChange({
                  ...service,
                  waitingList: v === 'yes' ? true : v === 'no' ? false : null,
                })
              }
            >
              <SelectTrigger className="h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="unknown">No especificado</SelectItem>
                <SelectItem value="yes">Sí</SelectItem>
                <SelectItem value="no">No</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <Label>¿Requiere tarjeta sanitaria?</Label>
            <Select
              value={
                service.healthCardRequired === true
                  ? 'yes'
                  : service.healthCardRequired === false
                    ? 'no'
                    : 'unknown'
              }
              onValueChange={(v) =>
                onChange({
                  ...service,
                  healthCardRequired: v === 'yes' ? true : v === 'no' ? false : null,
                })
              }
            >
              <SelectTrigger className="h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="unknown">No especificado</SelectItem>
                <SelectItem value="yes">Sí</SelectItem>
                <SelectItem value="no">No</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <Label>Documentación / notas públicas</Label>
            <Input
              type="text"
              value={service.publicNotes ?? ''}
              onChange={(e) => onChange({ ...service, publicNotes: e.target.value || undefined })}
              placeholder="Requisitos, plazas, observaciones públicas..."
              className="h-8 text-xs"
            />
          </div>
        </div>

        <div className="mt-3 border-t border-arrels-line pt-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-foreground">
              Ubicaciones adicionales / servicio móvil ({locations.length})
            </span>
            <Button type="button" variant="secondary" size="sm" onClick={addLocation}>
              <Plus className="h-3.5 w-3.5" />
              Añadir ubicación itinerante
            </Button>
          </div>
          {locations.length > 0 && (
            <div className="space-y-2">
              {locations.map((loc, locIdx) => (
                <div
                  key={locIdx}
                  className="grid gap-2 rounded-lg border border-arrels-line bg-muted p-2.5 md:grid-cols-4"
                >
                  <Input
                    type="text"
                    value={loc.label ?? ''}
                    onChange={(e) => updateLocation(locIdx, { label: e.target.value || undefined })}
                    placeholder="Etiqueta (ej. Martes mañana)"
                    className="h-8 text-xs"
                  />
                  <Input
                    type="text"
                    value={loc.address}
                    onChange={(e) => updateLocation(locIdx, { address: e.target.value })}
                    placeholder="Dirección exacta *"
                    className="h-8 text-xs"
                  />
                  <Select
                    value={loc.district ?? 'ciutat-vella'}
                    onValueChange={(v) =>
                      updateLocation(locIdx, { district: v as BarcelonaDistrictId })
                    }
                  >
                    <SelectTrigger className="h-8 text-xs">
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
                  <div className="flex items-center gap-1.5">
                    <Input
                      type="text"
                      value={loc.publicTransport ?? ''}
                      onChange={(e) =>
                        updateLocation(locIdx, { publicTransport: e.target.value || undefined })
                      }
                      placeholder="Metro / Bus"
                      className="h-8 text-xs"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => removeLocation(locIdx)}
                      className="h-8 w-8 shrink-0 text-red-700 hover:bg-red-50"
                    >
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
