'use client';

import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Lock,
  MapPin,
  Plus,
  Send,
  Sparkles,
} from 'lucide-react';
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
import { Accordion } from '@/components/ui/accordion';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Textarea } from '@/components/ui/textarea';
import { ServiceEditorCard } from './ServiceEditorCard';

export interface CenterFormSubmitPayload {
  center: Center;
  internal: CenterInternalData;
  reviewNote: string;
}

export type CenterFormAction = 'draft' | 'pending_review' | 'publish' | 'external_submit';

interface CenterEditorFormProps {
  mode: 'backoffice' | 'external_edit' | 'external_new';
  initialCenter: Center;
  initialInternal?: CenterInternalData;
  submitting?: boolean;
  onSubmitAction: (payload: CenterFormSubmitPayload, action: CenterFormAction) => Promise<void>;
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

const STATUS_HELP: Record<CenterStatus, string> = {
  active: 'Se publica en la guía al validar.',
  inactive: 'Se conserva, pero no aparece en la guía.',
  draft_only: 'Ficha de trabajo, nunca se publica.',
};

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
          {state.searchingContacts ? 'Buscando teléfono, email y web…' : 'Revisa los campos resaltados.'}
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
  onSubmitAction,
}: CenterEditorFormProps) {
  const [center, setCenter] = useState<Center>(initialCenter);
  const [internal, setInternal] = useState<CenterInternalData>(initialInternal);
  const [reviewNote, setReviewNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [openServices, setOpenServices] = useState<string[]>(
    initialCenter.services.length === 1 ? [initialCenter.services[0].id] : []
  );
  const [pendingAction, setPendingAction] = useState<CenterFormAction | null>(null);
  const topRef = useRef<HTMLDivElement>(null);

  const isBackoffice = mode === 'backoffice';

  function updateCenter<K extends keyof Center>(key: K, value: Center[K]) {
    setCenter((prev) => ({ ...prev, [key]: value }));
  }

  function updateInternal<K extends keyof CenterInternalData>(key: K, value: CenterInternalData[K]) {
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
    return autoFilled.has(key) ? 'border-arrels-success/60 bg-arrels-success/5 transition-colors' : undefined;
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

      setGeo({ status: 'success', source: input.source, message: summary, searchingContacts: shouldFetchContacts });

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

  async function resolveContacts(params: { name?: string; latitude: number; longitude: number; website?: string }) {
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
        setGeo((prev) => (prev.status === 'success' ? { ...prev, searchingContacts: false } : prev));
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
    const srv = createEmptyService(center.id || 'ctr-new', center.services.length + 1);
    setCenter((prev) => ({ ...prev, services: [...prev.services, srv] }));
    setOpenServices((prev) => [...prev, srv.id]);
  }

  async function triggerSubmit(action: CenterFormAction) {
    setFormError(null);
    if (!center.name.trim() || !center.address.trim()) {
      setFormError('Falta el nombre del centro o la dirección.');
      topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    setPendingAction(action);
    try {
      await onSubmitAction({ center, internal, reviewNote }, action);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Error al guardar los datos.');
      topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } finally {
      setPendingAction(null);
    }
  }

  const busyLabel = (action: CenterFormAction, idle: React.ReactNode, busy: string) =>
    submitting && pendingAction === action ? (
      <>
        <Loader2 className="h-4 w-4 animate-spin" />
        {busy}
      </>
    ) : (
      idle
    );

  const servicesInGuide = center.services.filter(
    (s) => s.status === 'active' && s.accessType === 'direct_access'
  ).length;

  // ── Secciones ─────────────────────────────────────────────────────────────

  const locationCard = (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle>Datos del centro</CardTitle>
          <Badge variant="success">Público</Badge>
        </div>
        <CardDescription>Lo que verá la gente en la guía digital y en el PDF.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {isBackoffice && (
          <div className="space-y-2 rounded-md border border-dashed border-arrels-border bg-arrels-soft/60 p-4">
            <Label htmlFor="google-maps-url" className="flex items-center gap-1.5 text-foreground">
              <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
              Rellenar desde Google Maps
            </Label>
            <p className="text-xs text-muted-foreground">
              Pega el enlace del sitio y completamos dirección, distrito y contactos.
            </p>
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
              />
              <Button
                type="button"
                variant="outline"
                onClick={() => void resolveFromMapsLink()}
                disabled={geo.status === 'loading' || !center.googleMapsUrl?.trim()}
                className="shrink-0"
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

        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-1.5 md:col-span-2">
            <Label htmlFor="center-name">
              Nombre del centro <span className="text-primary">*</span>
            </Label>
            <Input
              id="center-name"
              required
              value={center.name}
              onChange={(e) => editField('name', e.target.value)}
              placeholder="Ej: Casal Obert Raval"
              className={autoFillClass('name')}
            />
          </div>

          <div className="space-y-1.5 md:col-span-2">
            <Label htmlFor="center-address">
              Dirección <span className="text-primary">*</span>
            </Label>
            <Input
              id="center-address"
              required
              value={center.address}
              onChange={(e) => editField('address', e.target.value)}
              onBlur={() => {
                if (isBackoffice) void resolveFromAddress();
              }}
              placeholder="Calle y número"
              className={autoFillClass('address')}
            />
            {geo.source === 'address' && <GeoStatusLine state={geo} />}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="center-district">Distrito</Label>
            <Select value={center.district} onValueChange={(v) => editField('district', v as BarcelonaDistrictId)}>
              <SelectTrigger id="center-district" className={autoFillClass('district')}>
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
              inputMode="numeric"
              value={center.postalCode ?? ''}
              onChange={(e) => editField('postalCode', e.target.value || undefined)}
              placeholder="08001"
              className={autoFillClass('postalCode')}
            />
          </div>

          <div className="space-y-1.5 md:col-span-2">
            <Label htmlFor="center-transport">Cómo llegar (metro, bus)</Label>
            <Input
              id="center-transport"
              value={center.publicTransport ?? ''}
              onChange={(e) => updateCenter('publicTransport', e.target.value || undefined)}
              placeholder="Ej: Metro L2/L3 Paral·lel, Bus D20"
            />
          </div>

          {!isBackoffice && (
            <div className="space-y-1.5 md:col-span-2">
              <Label htmlFor="center-maps">Enlace de Google Maps</Label>
              <Input
                id="center-maps"
                type="url"
                value={center.googleMapsUrl ?? ''}
                onChange={(e) => updateCenter('googleMapsUrl', e.target.value || undefined)}
                placeholder="https://maps.google.com/…"
              />
            </div>
          )}
        </div>

        <Separator />

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="center-public-phone">Teléfono</Label>
            <Input
              id="center-public-phone"
              type="tel"
              value={center.publicPhone ?? ''}
              onChange={(e) => editField('publicPhone', e.target.value || undefined)}
              placeholder="93…"
              className={autoFillClass('publicPhone')}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="center-public-email">Email</Label>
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
            <Label htmlFor="center-public-website">Web</Label>
            <Input
              id="center-public-website"
              value={center.publicWebsite ?? ''}
              onChange={(e) => editField('publicWebsite', e.target.value || undefined)}
              onBlur={() => {
                if (isBackoffice) resolveContactsFromWebsite();
              }}
              placeholder="https://…"
              className={autoFillClass('publicWebsite')}
            />
          </div>
        </div>
      </CardContent>
    </Card>
  );

  const servicesCard = (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle>Servicios</CardTitle>
          <Badge variant="outline" className="tabular-nums">
            {servicesInGuide} de {center.services.length} en la guía
          </Badge>
        </div>
        <CardDescription>
          Qué ofrece el centro, en qué horario y con qué condiciones. Pulsa un servicio para editarlo.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {center.services.length === 0 ? (
          <div className="rounded-md border border-dashed border-border py-8 text-center text-sm text-muted-foreground">
            Todavía no hay servicios. Añade el primero.
          </div>
        ) : (
          <Accordion type="multiple" value={openServices} onValueChange={setOpenServices} className="space-y-2">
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
          </Accordion>
        )}
        <Button type="button" variant="outline" onClick={addService} className="w-full border-dashed">
          <Plus className="h-4 w-4" />
          Añadir servicio
        </Button>
      </CardContent>
    </Card>
  );

  const internalCard = isBackoffice ? (
    <Card className="border-dashed border-arrels-border">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-primary" />
            Notas internas
          </CardTitle>
          <Badge variant="secondary">Solo equipo Arrels</Badge>
        </div>
        <CardDescription>
          Nunca se muestra en la guía, en el PDF ni en el formulario de la entidad.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 md:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="internal-caller">Quién llama (Arrels)</Label>
          <Input
            id="internal-caller"
            value={internal.callerName ?? ''}
            onChange={(e) => updateInternal('callerName', e.target.value || undefined)}
            placeholder="Persona de Arrels que actualiza"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="internal-contact">Contacto en la entidad</Label>
          <Input
            id="internal-contact"
            value={internal.contactName ?? ''}
            onChange={(e) => updateInternal('contactName', e.target.value || undefined)}
            placeholder="Coordinador/a o responsable"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="internal-email">Email interno</Label>
          <Input
            id="internal-email"
            type="email"
            value={internal.contactEmail ?? ''}
            onChange={(e) => updateInternal('contactEmail', e.target.value || undefined)}
            placeholder="coordinacion@entidad.org"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="internal-phone">Teléfono directo</Label>
          <Input
            id="internal-phone"
            type="tel"
            value={internal.contactPhone ?? ''}
            onChange={(e) => updateInternal('contactPhone', e.target.value || undefined)}
            placeholder="600…"
          />
        </div>
        <div className="space-y-1.5 md:col-span-2">
          <Label htmlFor="internal-notes">Notas</Label>
          <Textarea
            id="internal-notes"
            rows={3}
            value={internal.internalNotes ?? ''}
            onChange={(e) => updateInternal('internalNotes', e.target.value || undefined)}
            placeholder="Contexto de la llamada, incidencias, acuerdos…"
          />
        </div>
      </CardContent>
    </Card>
  ) : mode === 'external_new' ? (
    <Card>
      <CardHeader>
        <CardTitle>Persona de contacto (opcional)</CardTitle>
        <CardDescription>
          Solo la verá el equipo de Arrels por si necesita confirmar algún dato antes de publicar.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 md:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="ext-contact-name">Nombre</Label>
          <Input
            id="ext-contact-name"
            value={internal.contactName ?? ''}
            onChange={(e) => updateInternal('contactName', e.target.value || undefined)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ext-contact-email">Email</Label>
          <Input
            id="ext-contact-email"
            type="email"
            value={internal.contactEmail ?? ''}
            onChange={(e) => updateInternal('contactEmail', e.target.value || undefined)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ext-contact-phone">Teléfono</Label>
          <Input
            id="ext-contact-phone"
            type="tel"
            value={internal.contactPhone ?? ''}
            onChange={(e) => updateInternal('contactPhone', e.target.value || undefined)}
          />
        </div>
      </CardContent>
    </Card>
  ) : null;

  const publishPanel = (
    <Card>
      <CardHeader>
        <CardTitle>{isBackoffice ? 'Publicación' : 'Enviar a Arrels'}</CardTitle>
        <CardDescription>
          {isBackoffice
            ? 'Elige cómo guardar los cambios.'
            : 'El equipo de Arrels revisará los cambios antes de publicarlos.'}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {isBackoffice && (
          <>
            <div className="space-y-1.5">
              <Label htmlFor="center-status">Estado de la ficha</Label>
              <Select value={center.status} onValueChange={(v) => updateCenter('status', v as CenterStatus)}>
                <SelectTrigger id="center-status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Publicable</SelectItem>
                  <SelectItem value="inactive">Desactivado</SelectItem>
                  <SelectItem value="draft_only">Solo borrador</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">{STATUS_HELP[center.status]}</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="center-ss">Servicios Sociales</Label>
              <Select
                value={center.socialServicesBlock}
                onValueChange={(v) => updateCenter('socialServicesBlock', v as SocialServicesBlock)}
              >
                <SelectTrigger id="center-ss">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No es Servicios Sociales</SelectItem>
                  <SelectItem value="SIS">SIS</SelectItem>
                  <SelectItem value="SAIER">SAIER</SelectItem>
                  <SelectItem value="CUESB">CUESB</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">Estos bloques se muestran siempre en la guía.</p>
            </div>
            <Separator />
          </>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="review-note">{isBackoffice ? 'Resumen del cambio' : 'Comentarios'}</Label>
          <Textarea
            id="review-note"
            rows={2}
            value={reviewNote}
            onChange={(e) => setReviewNote(e.target.value)}
            placeholder={
              isBackoffice ? 'Ej: Verificado por teléfono con coordinación' : 'Ej: Ampliamos el horario de desayunos'
            }
          />
          <p className="text-xs text-muted-foreground">Opcional. Queda en el histórico.</p>
        </div>
      </CardContent>
      <CardFooter className="flex-col items-stretch gap-2">
        {isBackoffice ? (
          <>
            <Button type="button" disabled={submitting} onClick={() => triggerSubmit('publish')}>
              {busyLabel(
                'publish',
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  Publicar en la guía
                </>,
                'Publicando…'
              )}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => triggerSubmit('pending_review')}
            >
              {busyLabel(
                'pending_review',
                <>
                  <Send className="h-4 w-4" />
                  Enviar a revisión
                </>,
                'Enviando…'
              )}
            </Button>
            <Button type="button" variant="ghost" disabled={submitting} onClick={() => triggerSubmit('draft')}>
              {busyLabel('draft', 'Guardar borrador', 'Guardando…')}
            </Button>
          </>
        ) : (
          <Button type="button" size="lg" disabled={submitting} onClick={() => triggerSubmit('external_submit')}>
            {busyLabel(
              'external_submit',
              <>
                <Send className="h-4 w-4" />
                Enviar cambios
              </>,
              'Enviando…'
            )}
          </Button>
        )}
      </CardFooter>
    </Card>
  );

  return (
    <div ref={topRef} className="scroll-mt-20 space-y-4">
      {formError && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>No se ha podido guardar</AlertTitle>
          <AlertDescription>{formError}</AlertDescription>
        </Alert>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-6">
          {locationCard}
          {servicesCard}
          {internalCard}
        </div>
        <aside aria-label="Publicación" className="lg:sticky lg:top-20">{publishPanel}</aside>
      </div>
    </div>
  );
}
