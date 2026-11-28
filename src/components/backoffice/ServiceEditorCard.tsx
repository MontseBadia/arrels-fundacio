'use client';

import React from 'react';
import type { Service, ServiceLocation } from '@/backend/catalog/domain/types';
import { BARCELONA_DISTRICTS, type BarcelonaDistrictId } from '@/backend/shared/domain/value-objects/District';
import {
  SERVICE_CATEGORIES,
  type AccessType,
  type AppointmentPolicy,
  type PetPolicy,
  type ServiceCategory,
  type ServiceStatus,
  type WomenPolicy,
} from '@/backend/shared/domain/value-objects/Policies';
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
    <div
      className={`rounded-xl border p-4 transition-colors ${
        service.status === 'inactive'
          ? 'border-arrels-line bg-gray-50 opacity-85'
          : 'border-arrels-border bg-white shadow-sm'
      }`}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-arrels-line pb-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-lg" aria-hidden="true">
            {CATEGORY_ICONS[service.category]}
          </span>
          <h4 className="font-editorial text-base font-bold text-arrels-ink">
            Servicio #{index + 1}: {CATEGORY_LABELS.es[service.category]}
          </h4>
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
              service.status === 'active'
                ? 'bg-green-100 text-arrels-success-dark'
                : 'bg-gray-200 text-gray-700'
            }`}
          >
            {service.status === 'active' ? 'Activo' : 'Inactivo'}
          </span>
          {service.accessType === 'referral_required' && (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-arrels-warning">
              Solo derivación (no visible en guía directa)
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              onChange({
                ...service,
                status: service.status === 'active' ? 'inactive' : 'active',
              })
            }
            className="rounded border border-arrels-line px-2.5 py-1 text-xs font-medium text-arrels-ink hover:bg-arrels-soft"
          >
            {service.status === 'active' ? 'Desactivar servicio' : 'Reactivar servicio'}
          </button>
          <button
            type="button"
            onClick={onRemove}
            className="rounded border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
          >
            Eliminar
          </button>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        <div>
          <label className="mb-1 block text-xs font-semibold text-arrels-ink">
            Categoría
          </label>
          <select
            value={service.category}
            onChange={(e) => onChange({ ...service, category: e.target.value as ServiceCategory })}
            className="w-full rounded-md border border-arrels-line bg-white px-2.5 py-1.5 text-sm text-arrels-ink"
          >
            {SERVICE_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {CATEGORY_ICONS[cat]} {CATEGORY_LABELS.es[cat]}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-arrels-ink">
            Nombre específico (opcional)
          </label>
          <input
            type="text"
            value={service.name ?? ''}
            onChange={(e) => onChange({ ...service, name: e.target.value || undefined })}
            placeholder="Ej: Comedor mediodía, Unidad móvil..."
            className="w-full rounded-md border border-arrels-line px-2.5 py-1.5 text-sm text-arrels-ink"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-arrels-ink">
            Tipo de acceso
          </label>
          <select
            value={service.accessType}
            onChange={(e) => onChange({ ...service, accessType: e.target.value as AccessType })}
            className="w-full rounded-md border border-arrels-line bg-white px-2.5 py-1.5 text-sm text-arrels-ink"
          >
            <option value="direct_access">Acceso directo (visible en guía)</option>
            <option value="referral_required">Derivación obligatoria (solo interno)</option>
          </select>
        </div>
      </div>

      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-semibold text-arrels-ink">
            Sub-servicios (separados por coma)
          </label>
          <input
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
            className="w-full rounded-md border border-arrels-line px-2.5 py-1.5 text-sm text-arrels-ink"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-arrels-ink">
            Estado del servicio
          </label>
          <select
            value={service.status}
            onChange={(e) => onChange({ ...service, status: e.target.value as ServiceStatus })}
            className="w-full rounded-md border border-arrels-line bg-white px-2.5 py-1.5 text-sm text-arrels-ink"
          >
            <option value="active">Activo</option>
            <option value="inactive">Inactivo / Cerrado temporalmente</option>
          </select>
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
        <div>
          <label className="mb-1 block text-xs font-semibold text-arrels-ink">
            Cita previa
          </label>
          <select
            value={service.appointmentPolicy}
            onChange={(e) =>
              onChange({ ...service, appointmentPolicy: e.target.value as AppointmentPolicy })
            }
            className="w-full rounded-md border border-arrels-line bg-white px-2.5 py-1.5 text-xs text-arrels-ink"
          >
            {(Object.keys(APPOINTMENT_POLICY_LABELS.es) as AppointmentPolicy[]).map((key) => (
              <option key={key} value={key}>
                {APPOINTMENT_POLICY_LABELS.es[key]}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={service.appointmentNotes ?? ''}
            onChange={(e) =>
              onChange({ ...service, appointmentNotes: e.target.value || undefined })
            }
            placeholder="Cómo pedir cita / teléfono..."
            className="mt-1.5 w-full rounded-md border border-arrels-line px-2.5 py-1 text-xs text-arrels-ink"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-arrels-ink">
            Política para mujeres
          </label>
          <select
            value={service.womenPolicy}
            onChange={(e) =>
              onChange({ ...service, womenPolicy: e.target.value as WomenPolicy })
            }
            className="w-full rounded-md border border-arrels-line bg-white px-2.5 py-1.5 text-xs text-arrels-ink"
          >
            {(Object.keys(WOMEN_POLICY_LABELS.es) as WomenPolicy[]).map((key) => (
              <option key={key} value={key}>
                {WOMEN_POLICY_LABELS.es[key]}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={service.womenNotes ?? ''}
            onChange={(e) => onChange({ ...service, womenNotes: e.target.value || undefined })}
            placeholder="Notas horario/espacio mujeres..."
            className="mt-1.5 w-full rounded-md border border-arrels-line px-2.5 py-1 text-xs text-arrels-ink"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-arrels-ink">
            Política de mascotas
          </label>
          <select
            value={service.petPolicy}
            onChange={(e) => onChange({ ...service, petPolicy: e.target.value as PetPolicy })}
            className="w-full rounded-md border border-arrels-line bg-white px-2.5 py-1.5 text-xs text-arrels-ink"
          >
            {(Object.keys(PET_POLICY_LABELS.es) as PetPolicy[]).map((key) => (
              <option key={key} value={key}>
                {PET_POLICY_LABELS.es[key]}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={service.petNotes ?? ''}
            onChange={(e) => onChange({ ...service, petNotes: e.target.value || undefined })}
            placeholder="Notas mascotas..."
            className="mt-1.5 w-full rounded-md border border-arrels-line px-2.5 py-1 text-xs text-arrels-ink"
          />
        </div>
      </div>

      <div className="mt-3 grid gap-3 md:grid-cols-3">
        <div>
          <label className="mb-1 block text-xs font-semibold text-arrels-ink">
            ¿Hay lista de espera?
          </label>
          <select
            value={
              service.waitingList === true
                ? 'yes'
                : service.waitingList === false
                  ? 'no'
                  : 'unknown'
            }
            onChange={(e) =>
              onChange({
                ...service,
                waitingList:
                  e.target.value === 'yes' ? true : e.target.value === 'no' ? false : null,
              })
            }
            className="w-full rounded-md border border-arrels-line bg-white px-2.5 py-1.5 text-xs text-arrels-ink"
          >
            <option value="unknown">No especificado</option>
            <option value="yes">Sí</option>
            <option value="no">No</option>
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-arrels-ink">
            ¿Requiere tarjeta sanitaria?
          </label>
          <select
            value={
              service.healthCardRequired === true
                ? 'yes'
                : service.healthCardRequired === false
                  ? 'no'
                  : 'unknown'
            }
            onChange={(e) =>
              onChange({
                ...service,
                healthCardRequired:
                  e.target.value === 'yes' ? true : e.target.value === 'no' ? false : null,
              })
            }
            className="w-full rounded-md border border-arrels-line bg-white px-2.5 py-1.5 text-xs text-arrels-ink"
          >
            <option value="unknown">No especificado</option>
            <option value="yes">Sí</option>
            <option value="no">No</option>
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-arrels-ink">
            Documentación / notas públicas
          </label>
          <input
            type="text"
            value={service.publicNotes ?? ''}
            onChange={(e) => onChange({ ...service, publicNotes: e.target.value || undefined })}
            placeholder="Requisitos, plazas, observaciones públicas..."
            className="w-full rounded-md border border-arrels-line px-2.5 py-1.5 text-xs text-arrels-ink"
          />
        </div>
      </div>

      {/* Ubicaciones múltiples para servicios móviles / itinerantes */}
      <div className="mt-3 border-t border-arrels-line pt-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-xs font-semibold text-arrels-ink">
            Ubicaciones adicionales / servicio móvil ({locations.length})
          </span>
          <button
            type="button"
            onClick={addLocation}
            className="rounded border border-arrels-border bg-arrels-soft px-2.5 py-1 text-xs font-medium text-arrels-primary hover:bg-arrels-tint/30"
          >
            + Añadir ubicación itinerante
          </button>
        </div>
        {locations.length > 0 && (
          <div className="space-y-2">
            {locations.map((loc, locIdx) => (
              <div
                key={locIdx}
                className="grid gap-2 rounded-md border border-arrels-line bg-arrels-surface p-2.5 md:grid-cols-4"
              >
                <input
                  type="text"
                  value={loc.label ?? ''}
                  onChange={(e) => updateLocation(locIdx, { label: e.target.value || undefined })}
                  placeholder="Etiqueta (ej. Martes mañana)"
                  className="rounded border border-arrels-line bg-white px-2 py-1 text-xs"
                />
                <input
                  type="text"
                  value={loc.address}
                  onChange={(e) => updateLocation(locIdx, { address: e.target.value })}
                  placeholder="Dirección exacta *"
                  className="rounded border border-arrels-line bg-white px-2 py-1 text-xs"
                />
                <select
                  value={loc.district ?? 'ciutat-vella'}
                  onChange={(e) =>
                    updateLocation(locIdx, { district: e.target.value as BarcelonaDistrictId })
                  }
                  className="rounded border border-arrels-line bg-white px-2 py-1 text-xs"
                >
                  {BARCELONA_DISTRICTS.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={loc.publicTransport ?? ''}
                    onChange={(e) =>
                      updateLocation(locIdx, { publicTransport: e.target.value || undefined })
                    }
                    placeholder="Metro / Bus"
                    className="w-full rounded border border-arrels-line bg-white px-2 py-1 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => removeLocation(locIdx)}
                    className="rounded px-2 py-1 text-xs text-red-700 hover:bg-red-50"
                  >
                    ✕
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
