'use client';

import React, { useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, MapPin, Plus, Sparkles } from 'lucide-react';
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
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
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
import { Textarea } from '@/components/ui/textarea';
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
  /** `accordion` agrupa cada sección en un desplegable; `cards` mantiene el diseño clásico. */
  layout?: 'cards' | 'accordion';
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

type AutoFillField =
  | 'name'
  | 'address'
  | 'postalCode'
  | 'district'
  | 'publicPhone'
  | 'publicEmail'
  | 'publicWebsite';

type GeoRequest =
  | { source: 'google_maps'; googleMapsUrl: string }
  | { source: 'address'; address: string };

interface ResolvedLocation {
  name?: string;
  address?: string;
  postalCode?: string;
  city?: string;
  district: BarcelonaDistrictId;
  districtName: string;
  latitude: number;
  longitude: number;
  googleMapsUrl: string;
}

interface FoundContacts {
  phone?: string;
  email?: string;
  website?: string;
}

interface GeoState {
  status: 'idle' | 'loading' | 'success' | 'not_found' | 'error';
  source?: GeoRequest['source'];
  message?: string;
  searchingContacts?: boolean;
}

function GeoStatusLine({ state }: { state: GeoState }) {
  if (state.status === 'idle') return null;
  if (state.status === 'loading') {
    return (
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground" aria-live="polite">
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        Buscando ubicación…
      </p>
    );
  }
  if (state.status === 'success') {
    return (
      <p className="flex items-start gap-1.5 text-xs text-arrels-success-dark" aria-live="polite">
        {state.searchingContacts ? (
          <Loader2 className="mt-px h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden="true" />
        ) : (
          <CheckCircle2 className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        )}
        <span>
          Ubicación encontrada{state.message ? `: ${state.message}` : ''}.{' '}
          {state.searchingContacts
            ? 'Buscando teléfono, email y web…'
            : 'Revisa los campos marcados.'}
        </span>
      </p>
    );
  }
  return (
    <p className="flex items-start gap-1.5 text-xs text-arrels-warning" aria-live="polite">
      <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{state.message}</span>
    </p>
  );
}

export function CenterEditorForm({
  mode,
  initialCenter,
  initialInternal = {},
  submitting = false,
  layout = 'cards',
  onSubmitAction,
}: CenterEditorFormProps) {
  const [center, setCenter] = useState<Center>(initialCenter);
  const [internal, setInternal] = useState<CenterInternalData>(initialInternal);
  const [reviewNote, setReviewNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [openSections, setOpenSections] = useState<string[]>(['public']);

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

  // ── Autocompletado de ubicación (Google Maps / dirección) ─────────────────
  const [geo, setGeo] = useState<GeoState>({ status: 'idle' });
  const [autoFilled, setAutoFilled] = useState<Set<AutoFillField>>(new Set());
  const lastResolvedAddress = useRef(initialCenter.address.trim());
  const lastScrapedWebsite = useRef((initialCenter.publicWebsite ?? '').trim());
  const contactReqId = useRef(0);
  const centerRef = useRef(center);
  centerRef.current = center;

  /** Edición manual: actualiza el campo y retira la marca de autocompletado. */
  function editField<K extends AutoFillField>(key: K, value: Center[K]) {
    updateCenter(key, value);
    setAutoFilled((prev) => {
      if (!prev.has(key)) return prev;
      const next = new Set(prev);
      next.delete(key);
      return next;
    });
  }

  function autoFillClass(key: AutoFillField): string | undefined {
    return autoFilled.has(key)
      ? 'border-arrels-success/60 bg-arrels-success/5 transition-colors'
      : undefined;
  }

  async function resolveLocation(input: GeoRequest) {
    setGeo({ status: 'loading', source: input.source });
    try {
      const res = await fetch('/api/backoffice/geocode', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input),
      });
      const json = (await res.json()) as { location?: ResolvedLocation | null; error?: string };
      if (!res.ok) {
        setGeo({ status: 'error', source: input.source, message: json.error ?? 'No se pudo localizar.' });
        return;
      }
      const loc = json.location;
      if (!loc) {
        setGeo({
          status: 'not_found',
          source: input.source,
          message:
            input.source === 'google_maps'
              ? 'No hemos podido leer la ubicación de este enlace. Rellena la dirección a mano.'
              : 'No hemos encontrado esta dirección. Revisa el código postal y el distrito.',
        });
        return;
      }

      const filled = new Set<AutoFillField>();
      const prev = centerRef.current;
      {
        const next: Center = { ...prev, latitude: loc.latitude, longitude: loc.longitude };
        if (input.source === 'google_maps') {
          if (loc.name && !prev.name.trim()) {
            next.name = loc.name;
            filled.add('name');
          }
          if (loc.address) {
            next.address = loc.address;
            filled.add('address');
          }
        } else if (!prev.googleMapsUrl?.trim()) {
          next.googleMapsUrl = loc.googleMapsUrl;
        }
        if (loc.postalCode) {
          next.postalCode = loc.postalCode;
          filled.add('postalCode');
        }
        if (loc.city) next.city = loc.city;
        next.district = loc.district;
        filled.add('district');
        centerRef.current = next;
        setCenter(next);
      }
      if (input.source === 'google_maps' && loc.address) {
        lastResolvedAddress.current = loc.address.trim();
      }
      setAutoFilled(filled);
      const summary = [loc.address, loc.postalCode, loc.districtName].filter(Boolean).join(' · ');
      const resolvedName = centerRef.current.name.trim() || loc.name;
      const shouldFetchContacts =
        !centerRef.current.publicPhone?.trim() ||
        !centerRef.current.publicEmail?.trim() ||
        !centerRef.current.publicWebsite?.trim();

      setGeo({
        status: 'success',
        source: input.source,
        message: summary,
        searchingContacts: shouldFetchContacts,
      });

      if (shouldFetchContacts) {
        void resolveContacts({
          name: resolvedName,
          latitude: loc.latitude,
          longitude: loc.longitude,
          website: centerRef.current.publicWebsite?.trim() || undefined,
        });
      }
    } catch {
      setGeo({ status: 'error', source: input.source, message: 'Error de conexión al localizar.' });
    }
  }

  async function resolveContacts(params: {
    name?: string;
    latitude: number;
    longitude: number;
    website?: string;
  }) {
    const reqId = ++contactReqId.current;
    try {
      const res = await fetch('/api/backoffice/geocode/contacts', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(params),
      });
      if (!res.ok || reqId !== contactReqId.current) return;
      const json = (await res.json()) as { contacts?: FoundContacts };
      const contacts = json.contacts;
      if (!contacts) return;

      const added: AutoFillField[] = [];
      const prev = centerRef.current;
      const next: Center = { ...prev };
      if (contacts.phone && !prev.publicPhone?.trim()) {
        next.publicPhone = contacts.phone;
        added.push('publicPhone');
      }
      if (contacts.email && !prev.publicEmail?.trim()) {
        next.publicEmail = contacts.email;
        added.push('publicEmail');
      }
      if (contacts.website && !prev.publicWebsite?.trim()) {
        next.publicWebsite = contacts.website;
        lastScrapedWebsite.current = contacts.website;
        added.push('publicWebsite');
      }
      if (added.length > 0) {
        centerRef.current = next;
        setCenter(next);
        setAutoFilled((prevSet) => {
          const merged = new Set(prevSet);
          for (const f of added) merged.add(f);
          return merged;
        });
      }
    } catch {
      // Best effort: no interrumpe el flujo si falla el enriquecimiento de contactos.
    } finally {
      if (reqId === contactReqId.current) {
        setGeo((prev) =>
          prev.status === 'success' ? { ...prev, searchingContacts: false } : prev
        );
      }
    }
  }

  function resolveContactsFromWebsite() {
    const website = center.publicWebsite?.trim();
    if (!website || website === lastScrapedWebsite.current) return;
    if (center.publicPhone?.trim() && center.publicEmail?.trim()) return;
    lastScrapedWebsite.current = website;
    void resolveContacts({
      name: center.name.trim() || undefined,
      latitude: center.latitude ?? 41.387,
      longitude: center.longitude ?? 2.17,
      website,
    });
  }

  function resolveFromMapsLink() {
    const url = center.googleMapsUrl?.trim();
    if (!url) return;
    return resolveLocation({ source: 'google_maps', googleMapsUrl: url });
  }

  function resolveFromAddress() {
    const address = center.address.trim();
    if (address.length < 4 || address === lastResolvedAddress.current) return;
    lastResolvedAddress.current = address;
    return resolveLocation({ source: 'address', address });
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
      setOpenSections((prev) => (prev.includes('public') ? prev : [...prev, 'public']));
      return;
    }
    try {
      await onSubmitAction({ center, internal, reviewNote }, action);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Error al guardar los datos.');
    }
  }

  const formErrorAlert = formError && (
    <div
      role="alert"
      className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800"
    >
      {formError}
    </div>
  );

  const publicFields = (
    <div className="grid gap-4 md:grid-cols-2">
      {isBackoffice && (
        <div className="space-y-2 rounded-xl border border-dashed border-arrels-border bg-arrels-soft/60 p-4 md:col-span-2">
          <div className="flex items-start gap-2">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <div>
              <Label htmlFor="google-maps-url" className="text-foreground">
                Rellenar desde Google Maps
              </Label>
            </div>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              id="google-maps-url"
              type="url"
              inputMode="url"
              value={center.googleMapsUrl ?? ''}
              onChange={(e) => updateCenter('googleMapsUrl', e.target.value || undefined)}
              onPaste={(e) => {
                const pasted = e.clipboardData.getData('text').trim();
                if (pasted) {
                  e.preventDefault();
                  updateCenter('googleMapsUrl', pasted);
                  void resolveLocation({ source: 'google_maps', googleMapsUrl: pasted });
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void resolveFromMapsLink();
                }
              }}
              placeholder="https://maps.app.goo.gl/…"
              className="bg-background"
            />
            <Button
              type="button"
              variant="outline"
              onClick={() => void resolveFromMapsLink()}
              disabled={geo.status === 'loading' || !center.googleMapsUrl?.trim()}
              className="shrink-0 bg-background"
            >
              {geo.status === 'loading' && geo.source === 'google_maps' ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <MapPin className="h-4 w-4" aria-hidden="true" />
              )}
              Autocompletar
            </Button>
          </div>
          {geo.source === 'google_maps' && <GeoStatusLine state={geo} />}
        </div>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="center-name">Nombre del recurso / entidad *</Label>
        <Input
          id="center-name"
          type="text"
          required
          value={center.name}
          onChange={(e) => editField('name', e.target.value)}
          placeholder="Ej: Casal Obert Raval"
          className={autoFillClass('name')}
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="center-address">Dirección completa *</Label>
        <Input
          id="center-address"
          type="text"
          required
          value={center.address}
          onChange={(e) => editField('address', e.target.value)}
          onBlur={() => {
            if (isBackoffice) void resolveFromAddress();
          }}
          placeholder="Calle, número, piso..."
          className={autoFillClass('address')}
        />
        {geo.source === 'address' && <GeoStatusLine state={geo} />}
      </div>

      <div className="space-y-1.5">
        <Label>Distrito de Barcelona</Label>
        <Select
          value={center.district}
          onValueChange={(v) => editField('district', v as BarcelonaDistrictId)}
        >
          <SelectTrigger className={autoFillClass('district')}>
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
        <Label htmlFor="center-postal-code">Código postal</Label>
        <Input
          id="center-postal-code"
          type="text"
          inputMode="numeric"
          value={center.postalCode ?? ''}
          onChange={(e) => editField('postalCode', e.target.value || undefined)}
          placeholder="08001"
          className={autoFillClass('postalCode')}
        />
      </div>

      <div className={isBackoffice ? 'space-y-1.5 md:col-span-2' : 'space-y-1.5'}>
        <Label>Transporte público (Metro / Bus)</Label>
        <Input
          type="text"
          value={center.publicTransport ?? ''}
          onChange={(e) => updateCenter('publicTransport', e.target.value || undefined)}
          placeholder="Ej: Metro L2/L3 Paral·lel, Bus D20"
        />
      </div>

      {!isBackoffice && (
        <div className="space-y-1.5">
          <Label>Enlace Google Maps</Label>
          <Input
            type="url"
            value={center.googleMapsUrl ?? ''}
            onChange={(e) => updateCenter('googleMapsUrl', e.target.value || undefined)}
            placeholder="https://maps.google.com/..."
          />
        </div>
      )}

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 md:col-span-2">
        <div className="space-y-1.5">
          <Label htmlFor="center-public-phone">Teléfono público</Label>
          <Input
            id="center-public-phone"
            type="text"
            value={center.publicPhone ?? ''}
            onChange={(e) => editField('publicPhone', e.target.value || undefined)}
            placeholder="93..."
            className={autoFillClass('publicPhone')}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="center-public-email">Email público</Label>
          <Input
            id="center-public-email"
            type="email"
            value={center.publicEmail ?? ''}
            onChange={(e) => editField('publicEmail', e.target.value || undefined)}
            placeholder="info@entidad.org"
            className={autoFillClass('publicEmail')}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="center-public-website">Web pública</Label>
          <Input
            id="center-public-website"
            type="text"
            value={center.publicWebsite ?? ''}
            onChange={(e) => editField('publicWebsite', e.target.value || undefined)}
            onBlur={() => {
              if (isBackoffice) resolveContactsFromWebsite();
            }}
            placeholder="https://..."
            className={autoFillClass('publicWebsite')}
          />
        </div>
      </div>

      {isBackoffice && (
        <>
          <div className="space-y-1.5">
            <Label>Bloque Servicios Sociales</Label>
            <Select
              value={center.socialServicesBlock}
              onValueChange={(v) =>
                updateCenter('socialServicesBlock', v as SocialServicesBlock)
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Ninguno (recurso estándar)</SelectItem>
                <SelectItem value="SIS">SIS (Servei d’Inserció Social)</SelectItem>
                <SelectItem value="SAIER">SAIER</SelectItem>
                <SelectItem value="CUESB">CUESB (Urgencias Sociales)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Estado del centro</Label>
            <Select
              value={center.status}
              onValueChange={(v) => updateCenter('status', v as CenterStatus)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="active">Activo (publicable)</SelectItem>
                <SelectItem value="inactive">Desactivado</SelectItem>
                <SelectItem value="draft_only">Solo borrador</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </>
      )}
    </div>
  );

  const internalFields = (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="space-y-1.5">
        <Label className="text-arrels-deep">
          Qui truca (voluntario/técnico que actualiza)
        </Label>
        <Input
          type="text"
          value={internal.callerName ?? ''}
          onChange={(e) => updateInternal('callerName', e.target.value || undefined)}
          placeholder="Nombre de la persona de Arrels"
        />
      </div>

      <div className="space-y-1.5">
        <Label className="text-arrels-deep">
          Persona de contacto interno en la entidad
        </Label>
        <Input
          type="text"
          value={internal.contactName ?? ''}
          onChange={(e) => updateInternal('contactName', e.target.value || undefined)}
          placeholder="Coordinador/a o responsable"
        />
      </div>

      <div className="space-y-1.5">
        <Label className="text-arrels-deep">Email de contacto interno</Label>
        <Input
          type="email"
          value={internal.contactEmail ?? ''}
          onChange={(e) => updateInternal('contactEmail', e.target.value || undefined)}
          placeholder="contacto.interno@entidad.org"
        />
      </div>

      <div className="space-y-1.5">
        <Label className="text-arrels-deep">
          Teléfono interno / directo de coordinación
        </Label>
        <Input
          type="text"
          value={internal.contactPhone ?? ''}
          onChange={(e) => updateInternal('contactPhone', e.target.value || undefined)}
          placeholder="600..."
        />
      </div>

      <div className="space-y-1.5 md:col-span-2">
        <Label className="text-arrels-deep">
          Notas internas (incidencias, contexto de llamada, acuerdos)
        </Label>
        <Textarea
          rows={3}
          value={internal.internalNotes ?? ''}
          onChange={(e) => updateInternal('internalNotes', e.target.value || undefined)}
          placeholder="Observaciones internas para el equipo de Arrels..."
        />
      </div>
    </div>
  );

  const externalContactFields = (
    <div className="grid gap-3 md:grid-cols-3">
      <Input
        type="text"
        value={internal.contactName ?? ''}
        onChange={(e) => updateInternal('contactName', e.target.value || undefined)}
        placeholder="Nombre de contacto"
      />
      <Input
        type="email"
        value={internal.contactEmail ?? ''}
        onChange={(e) => updateInternal('contactEmail', e.target.value || undefined)}
        placeholder="Email de contacto"
      />
      <Input
        type="text"
        value={internal.contactPhone ?? ''}
        onChange={(e) => updateInternal('contactPhone', e.target.value || undefined)}
        placeholder="Teléfono de contacto"
      />
    </div>
  );

  const servicesList = (
    <>
      {center.services.length === 0 ? (
        <Card className="border-dashed bg-muted">
          <CardContent className="p-6 text-center text-sm text-muted-foreground">
            Este centro todavía no tiene servicios configurados. Pulsa &ldquo;Añadir servicio&rdquo; para empezar.
          </CardContent>
        </Card>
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
    </>
  );

  const addServiceButton = (
    <Button type="button" onClick={addService}>
      <Plus className="h-4 w-4" />
      Añadir servicio
    </Button>
  );

  const reviewNoteLabel = isBackoffice
    ? 'Nota de revisión / resumen del cambio (opcional)'
    : 'Comentarios adicionales para el equipo de Arrels (opcional)';

  const reviewNoteInput = (
    <Input
      id="review-note"
      type="text"
      value={reviewNote}
      onChange={(e) => setReviewNote(e.target.value)}
      placeholder={
        isBackoffice
          ? 'Ej: Verificado por teléfono con coordinación'
          : 'Ej: Hemos ampliado horario de desayunos en invierno'
      }
    />
  );

  const actionsBar = (
    <div className="sticky bottom-4 z-20 flex flex-wrap items-center justify-end gap-3 rounded-2xl border border-border bg-background/95 p-4 shadow-lg backdrop-blur">
      {isBackoffice ? (
        <>
          <Button
            type="button"
            variant="outline"
            disabled={submitting}
            onClick={() => triggerSubmit('draft')}
          >
            Guardar como borrador
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={submitting}
            onClick={() => triggerSubmit('pending_review')}
          >
            Enviar a Pendientes de revisión
          </Button>
          <Button
            type="button"
            disabled={submitting}
            onClick={() => triggerSubmit('publish')}
            className="bg-arrels-success text-white hover:bg-arrels-success-dark"
          >
            {submitting ? 'Guardando...' : 'Publicar directamente en la guía'}
          </Button>
        </>
      ) : (
        <Button
          type="button"
          size="lg"
          disabled={submitting}
          onClick={() => triggerSubmit('external_submit')}
        >
          {submitting ? 'Enviando propuesta...' : 'Enviar actualización para revisión de Arrels'}
        </Button>
      )}
    </div>
  );

  if (layout === 'accordion') {
    const itemClass = 'overflow-hidden rounded-2xl border border-border bg-card shadow-sm';
    const triggerClass = 'px-5 py-4 hover:no-underline hover:bg-muted/40';
    const contentClass = 'border-t border-arrels-line px-5 pb-5 pt-5';

    return (
      <div className="space-y-6">
        {formErrorAlert}

        <Accordion
          type="multiple"
          value={openSections}
          onValueChange={setOpenSections}
          className="space-y-3"
        >
          <AccordionItem value="public" className={itemClass}>
            <AccordionTrigger className={triggerClass}>
              <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="font-editorial text-lg font-bold text-foreground">
                    Información pública del recurso
                  </h2>
                  <p className="text-xs font-normal text-muted-foreground">
                    Se muestra en la Guía de Calle digital y en el PDF imprimible cuando está publicada.
                  </p>
                </div>
                <Badge variant="success">Público · Guía y PDF</Badge>
              </div>
            </AccordionTrigger>
            <AccordionContent className={contentClass}>{publicFields}</AccordionContent>
          </AccordionItem>

          {isBackoffice ? (
            <AccordionItem
              value="internal"
              className={`${itemClass} border-dashed border-arrels-warning/60`}
            >
              <AccordionTrigger className={triggerClass}>
                <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="font-editorial text-lg font-bold text-arrels-deep">
                      Información interna · Uso exclusivo Arrels
                    </h2>
                    <p className="text-xs font-normal text-muted-foreground">
                      Registro de llamadas y contacto privado. Nunca se expone en el Frontoffice, PDF ni formulario externo.
                    </p>
                  </div>
                  <Badge>Confidencial · Solo Backoffice</Badge>
                </div>
              </AccordionTrigger>
              <AccordionContent className={`${contentClass} bg-secondary/60`}>
                {internalFields}
              </AccordionContent>
            </AccordionItem>
          ) : (
            mode === 'external_new' && (
              <AccordionItem value="internal" className={itemClass}>
                <AccordionTrigger className={triggerClass}>
                  <div className="min-w-0">
                    <h2 className="font-editorial text-lg font-bold text-foreground">
                      Persona de contacto para verificación (opcional)
                    </h2>
                    <p className="text-xs font-normal text-muted-foreground">
                      Solo la verá el equipo de Arrels por si necesitamos confirmar algún dato antes de publicar.
                    </p>
                  </div>
                </AccordionTrigger>
                <AccordionContent className={contentClass}>{externalContactFields}</AccordionContent>
              </AccordionItem>
            )
          )}

          <AccordionItem value="services" className={itemClass}>
            <AccordionTrigger className={triggerClass}>
              <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="font-editorial text-lg font-bold text-foreground">
                    Servicios del centro
                  </h2>
                  <p className="text-xs font-normal text-muted-foreground">
                    Horarios, acceso directo o derivación, políticas de mujeres y mascotas.
                  </p>
                </div>
                <Badge variant="outline" className="tabular-nums">
                  {center.services.length} {center.services.length === 1 ? 'servicio' : 'servicios'}
                </Badge>
              </div>
            </AccordionTrigger>
            <AccordionContent className={`${contentClass} space-y-4`}>
              {servicesList}
              <div className="flex justify-end">{addServiceButton}</div>
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="review" className={itemClass}>
            <AccordionTrigger className={triggerClass}>
              <div className="min-w-0">
                <h2 className="font-editorial text-lg font-bold text-foreground">
                  {isBackoffice ? 'Nota de revisión' : 'Comentarios adicionales'}
                </h2>
                <p className="text-xs font-normal text-muted-foreground">
                  {isBackoffice
                    ? 'Resumen opcional del cambio para el historial de versiones.'
                    : 'Mensaje opcional para el equipo de Arrels.'}
                </p>
              </div>
            </AccordionTrigger>
            <AccordionContent className={`${contentClass} space-y-1.5`}>
              <Label htmlFor="review-note">{reviewNoteLabel}</Label>
              {reviewNoteInput}
            </AccordionContent>
          </AccordionItem>
        </Accordion>

        {actionsBar}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {formErrorAlert}

      <Card className="border-2 border-border" aria-labelledby="public-info-heading">
        <CardContent className="p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-arrels-line pb-3">
            <div>
              <h2
                id="public-info-heading"
                className="font-editorial text-xl font-bold text-foreground"
              >
                Información Pública del Recurso
              </h2>
              <p className="text-xs text-muted-foreground">
                Estos datos se muestran en la Guía de Calle digital y en el PDF imprimible cuando están publicados.
              </p>
            </div>
            <Badge variant="success">Público · Guía y PDF</Badge>
          </div>

          {publicFields}
        </CardContent>
      </Card>

      {isBackoffice ? (
        <Card
          className="border-2 border-dashed border-arrels-warning/60 bg-secondary"
          aria-labelledby="internal-info-heading"
        >
          <CardContent className="p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
              <div>
                <h2
                  id="internal-info-heading"
                  className="font-editorial text-xl font-bold text-arrels-deep"
                >
                  Información Interna · Uso Exclusivo Arrels
                </h2>
                <p className="text-xs text-primary">
                  Registro de llamadas telefónicas y contacto privado. Nunca se expone en el Frontoffice, PDF ni formulario externo.
                </p>
              </div>
              <Badge>Confidencial · Solo Backoffice</Badge>
            </div>

            {internalFields}
          </CardContent>
        </Card>
      ) : (
        mode === 'external_new' && (
          <Card className="bg-secondary">
            <CardContent className="p-5">
              <h2 className="font-editorial text-lg font-bold text-foreground">
                Persona de contacto para verificación (opcional)
              </h2>
              <p className="mb-3 text-xs text-muted-foreground">
                Estos datos solo los verá el equipo de Arrels por si necesitamos confirmar algún horario antes de publicar.
              </p>
              {externalContactFields}
            </CardContent>
          </Card>
        )
      )}

      <section aria-labelledby="services-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="services-heading" className="font-editorial text-xl font-bold text-foreground">
              Servicios del Centro ({center.services.length})
            </h2>
            <p className="text-xs text-muted-foreground">
              Configura horarios, acceso directo vs. derivación, políticas de mujeres y mascotas.
            </p>
          </div>
          {addServiceButton}
        </div>

        {servicesList}
      </section>

      <Card className="border-arrels-line bg-muted">
        <CardContent className="space-y-1.5 p-4">
          <Label htmlFor="review-note">{reviewNoteLabel}</Label>
          {reviewNoteInput}
        </CardContent>
      </Card>

      {actionsBar}
    </div>
  );
}
