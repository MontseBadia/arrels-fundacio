'use client';

import React, { useState } from 'react';
import type {
  Center,
  CenterInternalData,
  Service,
  SocialServicesBlock,
} from '@/backend/catalog/domain/types';
import {
  BARCELONA_DISTRICTS,
  type BarcelonaDistrictId,
} from '@/backend/shared/domain/value-objects/District';
import type { CenterStatus } from '@/backend/shared/domain/value-objects/Policies';
import { ServiceEditorCard } from './ServiceEditorCard';

export interface CenterFormSubmitPayload {
  center: Center;
  internal: CenterInternalData;
  reviewNote: string;
}

interface CenterEditorFormProps {
  mode: 'backoffice' | 'external_edit' | 'external_new';
  initialCenter: Center;
  initialInternal?: CenterInternalData;
  submitting?: boolean;
  onSubmitAction: (
    payload: CenterFormSubmitPayload,
    action: 'draft' | 'pending_review' | 'publish' | 'external_submit'
  ) => Promise<void>;
}

function createEmptyService(centerId: string, idx: number): Service {
  return {
    id: `${centerId}-srv-${Date.now()}-${idx}`,
    category: 'alimentacion',
    subServices: [],
    accessType: 'direct_access',
    status: 'active',
    schedule: { is24h: false, slots: [] },
    appointmentPolicy: 'none',
    womenPolicy: 'none',
    petPolicy: 'not_allowed',
  };
}

export function CenterEditorForm({
  mode,
  initialCenter,
  initialInternal = {},
  submitting = false,
  onSubmitAction,
}: CenterEditorFormProps) {
  const [center, setCenter] = useState<Center>(initialCenter);
  const [internal, setInternal] = useState<CenterInternalData>(initialInternal);
  const [reviewNote, setReviewNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const isBackoffice = mode === 'backoffice';

  function updateCenter<K extends keyof Center>(key: K, value: Center[K]) {
    setCenter((prev) => ({ ...prev, [key]: value }));
  }

  function updateInternal<K extends keyof CenterInternalData>(
    key: K,
    value: CenterInternalData[K]
  ) {
    setInternal((prev) => ({ ...prev, [key]: value }));
  }

  function addService() {
    setCenter((prev) => ({
      ...prev,
      services: [
        ...(prev.services ?? []),
        createEmptyService(prev.id || 'ctr-new', (prev.services ?? []).length + 1),
      ],
    }));
  }

  async function triggerSubmit(
    action: 'draft' | 'pending_review' | 'publish' | 'external_submit'
  ) {
    setFormError(null);
    if (!center.name.trim() || !center.address.trim()) {
      setFormError('El nombre del recurso y la dirección son obligatorios.');
      return;
    }
    try {
      await onSubmitAction({ center, internal, reviewNote }, action);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Error al guardar los datos.');
    }
  }

  return (
    <div className="space-y-6">
      {formError && (
        <div
          role="alert"
          className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {formError}
        </div>
      )}

      {/* SECCIÓN A: INFORMACIÓN PÚBLICA */}
      <section
        aria-labelledby="public-info-heading"
        className="rounded-xl border-2 border-arrels-border bg-white p-5 shadow-sm"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-arrels-line pb-3">
          <div>
            <h2
              id="public-info-heading"
              className="font-editorial text-xl font-bold text-arrels-ink"
            >
              Información Pública del Recurso
            </h2>
            <p className="text-xs text-arrels-muted">
              Estos datos se muestran en la Guía de Calle digital y en el PDF imprimible cuando están publicados.
            </p>
          </div>
          <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-semibold text-arrels-success-dark">
            Público · Guía y PDF
          </span>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-arrels-ink">
              Nombre del recurso / entidad *
            </label>
            <input
              type="text"
              required
              value={center.name}
              onChange={(e) => updateCenter('name', e.target.value)}
              placeholder="Ej: Casal Obert Raval"
              className="w-full rounded-md border border-arrels-line px-3 py-2 text-sm text-arrels-ink"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-arrels-ink">
              Dirección completa *
            </label>
            <input
              type="text"
              required
              value={center.address}
              onChange={(e) => updateCenter('address', e.target.value)}
              placeholder="Calle, número, piso..."
              className="w-full rounded-md border border-arrels-line px-3 py-2 text-sm text-arrels-ink"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-arrels-ink">
              Distrito de Barcelona
            </label>
            <select
              value={center.district}
              onChange={(e) => updateCenter('district', e.target.value as BarcelonaDistrictId)}
              className="w-full rounded-md border border-arrels-line bg-white px-3 py-2 text-sm text-arrels-ink"
            >
              {BARCELONA_DISTRICTS.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-arrels-ink">C. Postal</label>
              <input
                type="text"
                value={center.postalCode ?? ''}
                onChange={(e) => updateCenter('postalCode', e.target.value || undefined)}
                placeholder="08001"
                className="w-full rounded-md border border-arrels-line px-2.5 py-2 text-sm text-arrels-ink"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-arrels-ink">Latitud</label>
              <input
                type="number"
                step="any"
                value={center.latitude ?? ''}
                onChange={(e) =>
                  updateCenter('latitude', e.target.value === '' ? null : Number(e.target.value))
                }
                placeholder="41.38"
                className="w-full rounded-md border border-arrels-line px-2.5 py-2 text-sm text-arrels-ink"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-arrels-ink">Longitud</label>
              <input
                type="number"
                step="any"
                value={center.longitude ?? ''}
                onChange={(e) =>
                  updateCenter('longitude', e.target.value === '' ? null : Number(e.target.value))
                }
                placeholder="2.17"
                className="w-full rounded-md border border-arrels-line px-2.5 py-2 text-sm text-arrels-ink"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-arrels-ink">
              Transporte público (Metro / Bus)
            </label>
            <input
              type="text"
              value={center.publicTransport ?? ''}
              onChange={(e) => updateCenter('publicTransport', e.target.value || undefined)}
              placeholder="Ej: Metro L2/L3 Paral·lel, Bus D20"
              className="w-full rounded-md border border-arrels-line px-3 py-2 text-sm text-arrels-ink"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-arrels-ink">
              Enlace Google Maps
            </label>
            <input
              type="url"
              value={center.googleMapsUrl ?? ''}
              onChange={(e) => updateCenter('googleMapsUrl', e.target.value || undefined)}
              placeholder="https://maps.google.com/..."
              className="w-full rounded-md border border-arrels-line px-3 py-2 text-sm text-arrels-ink"
            />
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 md:col-span-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-arrels-ink">
                Teléfono público
              </label>
              <input
                type="text"
                value={center.publicPhone ?? ''}
                onChange={(e) => updateCenter('publicPhone', e.target.value || undefined)}
                placeholder="93..."
                className="w-full rounded-md border border-arrels-line px-3 py-2 text-sm text-arrels-ink"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-arrels-ink">
                Email público
              </label>
              <input
                type="email"
                value={center.publicEmail ?? ''}
                onChange={(e) => updateCenter('publicEmail', e.target.value || undefined)}
                placeholder="info@entidad.org"
                className="w-full rounded-md border border-arrels-line px-3 py-2 text-sm text-arrels-ink"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-arrels-ink">
                Web pública
              </label>
              <input
                type="text"
                value={center.publicWebsite ?? ''}
                onChange={(e) => updateCenter('publicWebsite', e.target.value || undefined)}
                placeholder="https://..."
                className="w-full rounded-md border border-arrels-line px-3 py-2 text-sm text-arrels-ink"
              />
            </div>
          </div>

          {isBackoffice && (
            <>
              <div>
                <label className="mb-1 block text-xs font-semibold text-arrels-ink">
                  Bloque Servicios Sociales
                </label>
                <select
                  value={center.socialServicesBlock}
                  onChange={(e) =>
                    updateCenter('socialServicesBlock', e.target.value as SocialServicesBlock)
                  }
                  className="w-full rounded-md border border-arrels-line bg-white px-3 py-2 text-sm text-arrels-ink"
                >
                  <option value="none">Ninguno (recurso estándar)</option>
                  <option value="SIS">SIS (Servei d’Inserció Social)</option>
                  <option value="SAIER">SAIER</option>
                  <option value="CUESB">CUESB (Urgencias Sociales)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-arrels-ink">
                  Estado del centro
                </label>
                <select
                  value={center.status}
                  onChange={(e) => updateCenter('status', e.target.value as CenterStatus)}
                  className="w-full rounded-md border border-arrels-line bg-white px-3 py-2 text-sm text-arrels-ink"
                >
                  <option value="active">Activo (publicable)</option>
                  <option value="inactive">Desactivado</option>
                  <option value="draft_only">Solo borrador</option>
                </select>
              </div>
            </>
          )}
        </div>
      </section>

      {/* SECCIÓN B: INFORMACIÓN INTERNA (SOLO BACKOFFICE ARRELS) */}
      {isBackoffice ? (
        <section
          aria-labelledby="internal-info-heading"
          className="rounded-xl border-2 border-dashed border-arrels-warning/60 bg-arrels-soft p-5"
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-arrels-border pb-3">
            <div>
              <h2
                id="internal-info-heading"
                className="font-editorial text-xl font-bold text-arrels-deep"
              >
                Información Interna · Uso Exclusivo Arrels
              </h2>
              <p className="text-xs text-arrels-primary">
                Registro de llamadas telefónicas y contacto privado. Nunca se expone en el Frontoffice, PDF ni formulario externo.
              </p>
            </div>
            <span className="rounded-full bg-arrels-primary px-3 py-1 text-xs font-semibold text-white">
              Confidencial · Solo Backoffice
            </span>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-arrels-deep">
                Qui truca (voluntario/técnico que actualiza)
              </label>
              <input
                type="text"
                value={internal.callerName ?? ''}
                onChange={(e) => updateInternal('callerName', e.target.value || undefined)}
                placeholder="Nombre de la persona de Arrels"
                className="w-full rounded-md border border-arrels-border bg-white px-3 py-2 text-sm text-arrels-ink"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-arrels-deep">
                Persona de contacto interno en la entidad
              </label>
              <input
                type="text"
                value={internal.contactName ?? ''}
                onChange={(e) => updateInternal('contactName', e.target.value || undefined)}
                placeholder="Coordinador/a o responsable"
                className="w-full rounded-md border border-arrels-border bg-white px-3 py-2 text-sm text-arrels-ink"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-arrels-deep">
                Email de contacto interno
              </label>
              <input
                type="email"
                value={internal.contactEmail ?? ''}
                onChange={(e) => updateInternal('contactEmail', e.target.value || undefined)}
                placeholder="contacto.interno@entidad.org"
                className="w-full rounded-md border border-arrels-border bg-white px-3 py-2 text-sm text-arrels-ink"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-arrels-deep">
                Teléfono interno / directo de coordinación
              </label>
              <input
                type="text"
                value={internal.contactPhone ?? ''}
                onChange={(e) => updateInternal('contactPhone', e.target.value || undefined)}
                placeholder="600..."
                className="w-full rounded-md border border-arrels-border bg-white px-3 py-2 text-sm text-arrels-ink"
              />
            </div>

            <div className="md:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-arrels-deep">
                Notas internas (incidencias, contexto de llamada, acuerdos)
              </label>
              <textarea
                rows={3}
                value={internal.internalNotes ?? ''}
                onChange={(e) => updateInternal('internalNotes', e.target.value || undefined)}
                placeholder="Observaciones internas para el equipo de Arrels..."
                className="w-full rounded-md border border-arrels-border bg-white px-3 py-2 text-sm text-arrels-ink"
              />
            </div>
          </div>
        </section>
      ) : (
        mode === 'external_new' && (
          <section className="rounded-xl border border-arrels-border bg-arrels-soft p-5">
            <h2 className="font-editorial text-lg font-bold text-arrels-ink">
              Persona de contacto para verificación (opcional)
            </h2>
            <p className="mb-3 text-xs text-arrels-muted">
              Estos datos solo los verá el equipo de Arrels por si necesitamos confirmar algún horario antes de publicar.
            </p>
            <div className="grid gap-3 md:grid-cols-3">
              <input
                type="text"
                value={internal.contactName ?? ''}
                onChange={(e) => updateInternal('contactName', e.target.value || undefined)}
                placeholder="Nombre de contacto"
                className="rounded-md border border-arrels-border bg-white px-3 py-2 text-sm"
              />
              <input
                type="email"
                value={internal.contactEmail ?? ''}
                onChange={(e) => updateInternal('contactEmail', e.target.value || undefined)}
                placeholder="Email de contacto"
                className="rounded-md border border-arrels-border bg-white px-3 py-2 text-sm"
              />
              <input
                type="text"
                value={internal.contactPhone ?? ''}
                onChange={(e) => updateInternal('contactPhone', e.target.value || undefined)}
                placeholder="Teléfono de contacto"
                className="rounded-md border border-arrels-border bg-white px-3 py-2 text-sm"
              />
            </div>
          </section>
        )
      )}

      {/* SECCIÓN C: SERVICIOS OFRECIDOS */}
      <section aria-labelledby="services-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="services-heading" className="font-editorial text-xl font-bold text-arrels-ink">
              Servicios del Centro ({center.services.length})
            </h2>
            <p className="text-xs text-arrels-muted">
              Configura horarios, acceso directo vs. derivación, políticas de mujeres y mascotas.
            </p>
          </div>
          <button
            type="button"
            onClick={addService}
            className="rounded-lg bg-arrels-primary px-4 py-2 text-sm font-semibold text-white hover:bg-arrels-hover"
          >
            + Añadir servicio
          </button>
        </div>

        {center.services.length === 0 ? (
          <div className="rounded-xl border border-dashed border-arrels-border bg-arrels-surface p-6 text-center text-sm text-arrels-muted">
            Este centro todavía no tiene servicios configurados. Pulsa &ldquo;+ Añadir servicio&rdquo; para empezar.
          </div>
        ) : (
          <div className="space-y-4">
            {center.services.map((srv, idx) => (
              <ServiceEditorCard
                key={srv.id}
                service={srv}
                index={idx}
                mode={isBackoffice ? 'backoffice' : 'external'}
                onChange={(updated) =>
                  setCenter((prev) => ({
                    ...prev,
                    services: prev.services.map((s, i) => (i === idx ? updated : s)),
                  }))
                }
                onRemove={() =>
                  setCenter((prev) => ({
                    ...prev,
                    services: prev.services.filter((_, i) => i !== idx),
                  }))
                }
              />
            ))}
          </div>
        )}
      </section>

      {/* COMENTARIO DE ENVÍO / REVISIÓN */}
      <section className="rounded-xl border border-arrels-line bg-arrels-surface p-4">
        <label className="mb-1 block text-xs font-semibold text-arrels-ink">
          {isBackoffice
            ? 'Nota de revisión / resumen del cambio (opcional)'
            : 'Comentarios adicionales para el equipo de Arrels (opcional)'}
        </label>
        <input
          type="text"
          value={reviewNote}
          onChange={(e) => setReviewNote(e.target.value)}
          placeholder={
            isBackoffice
              ? 'Ej: Verificado por teléfono con coordinación'
              : 'Ej: Hemos ampliado horario de desayunos en invierno'
          }
          className="w-full rounded-md border border-arrels-line bg-white px-3 py-2 text-sm text-arrels-ink"
        />
      </section>

      {/* BOTONERA DE ACCIÓN */}
      <div className="sticky bottom-4 z-20 flex flex-wrap items-center justify-end gap-3 rounded-xl border border-arrels-border bg-white/95 p-4 shadow-lg backdrop-blur">
        {isBackoffice ? (
          <>
            <button
              type="button"
              disabled={submitting}
              onClick={() => triggerSubmit('draft')}
              className="rounded-lg border border-arrels-line bg-white px-4 py-2 text-sm font-medium text-arrels-ink hover:bg-arrels-surface disabled:opacity-50"
            >
              Guardar como borrador
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => triggerSubmit('pending_review')}
              className="rounded-lg border border-arrels-primary bg-arrels-soft px-4 py-2 text-sm font-semibold text-arrels-primary hover:bg-arrels-tint/30 disabled:opacity-50"
            >
              Enviar a Pendientes de revisión
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => triggerSubmit('publish')}
              className="rounded-lg bg-arrels-success px-5 py-2 text-sm font-semibold text-white hover:bg-arrels-success-dark disabled:opacity-50"
            >
              {submitting ? 'Guardando...' : 'Publicar directamente en la guía'}
            </button>
          </>
        ) : (
          <button
            type="button"
            disabled={submitting}
            onClick={() => triggerSubmit('external_submit')}
            className="rounded-lg bg-arrels-primary px-6 py-2.5 text-sm font-semibold text-white hover:bg-arrels-hover disabled:opacity-50"
          >
            {submitting ? 'Enviando propuesta...' : 'Enviar actualización para revisión de Arrels'}
          </button>
        )}
      </div>
    </div>
  );
}
