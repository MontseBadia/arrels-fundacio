'use client';

import React from 'react';
import { Check, Globe, Mail, MapPin, Navigation, Phone, TrainFront, X } from 'lucide-react';
import type { PublicCenter, PublicService } from '@/backend/catalog/domain/types';
import { getDistrictName } from '@/backend/shared/domain/value-objects/District';
import type { Lang } from '@/backend/shared/domain/value-objects/Policies';
import { formatSchedule, type Schedule } from '@/backend/shared/domain/value-objects/Schedule';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Sheet, SheetClose, SheetContent, SheetTitle } from '@/components/ui/sheet';
import {
  APPOINTMENT_POLICY_LABELS,
  CATEGORY_LABELS,
  PET_POLICY_LABELS,
  UI_TEXT,
  WOMEN_POLICY_LABELS,
} from '@/lib/i18n/translations';
import {
  DAY_NAMES,
  describeOpeningStatus,
  formatDistance,
  getMadridNow,
  getOpeningStatus,
  hasStructuredSchedule,
  scheduleDayRows,
  type OpeningStatus,
} from '@/lib/frontoffice/opening-status';
import { GuideIcon } from './GuideIcon';

interface CenterDetailDrawerProps {
  center: PublicCenter | null;
  lang: Lang;
  isSelectedForPdf: boolean;
  onToggleSelectForPdf: (centerId: string) => void;
  onClose: () => void;
  /** Distancia desde la ubicación del usuario, si se conoce. */
  distanceMeters?: number | null;
}

const DESKTOP_QUERY = '(min-width: 640px)';

/** SSR-safe: en servidor se asume escritorio; el sheet solo se pinta en cliente al abrirse. */
function useIsDesktop(): boolean {
  return React.useSyncExternalStore(
    (onChange) => {
      if (typeof window === 'undefined' || !window.matchMedia) return () => {};
      const mql = window.matchMedia(DESKTOP_QUERY);
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    },
    () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(DESKTOP_QUERY).matches : true),
    () => true
  );
}

/** Hora actual, refrescada cada minuto mientras el panel está abierto. */
function useNow(active: boolean): Date {
  const [now, setNow] = React.useState(() => new Date());
  React.useEffect(() => {
    if (!active) return;
    setNow(new Date());
    const id = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, [active]);
  return now;
}

function resolveDirectionsLink(center: PublicCenter): string {
  if (typeof center.latitude === 'number' && typeof center.longitude === 'number') {
    return `https://www.google.com/maps/dir/?api=1&destination=${center.latitude},${center.longitude}`;
  }
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
    `${center.address}, ${center.city || 'Barcelona'}`
  )}`;
}

/** Primer número del campo de teléfono, apto para `tel:`. */
function telHref(phone: string): string {
  const first = phone.split(/[/,;]| o | i /)[0] ?? phone;
  return `tel:${first.replace(/[^\d+]/g, '')}`;
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function StatusLine({
  status,
  lang,
  size = 'lg',
}: {
  status: OpeningStatus;
  lang: Lang;
  size?: 'lg' | 'sm';
}) {
  const { label, detail } = describeOpeningStatus(status, lang);
  const isOpen = status.kind === 'open' || status.kind === 'open24h';
  return (
    <p className={`flex items-center gap-2 text-arrels-ink ${size === 'lg' ? 'text-[0.9375rem]' : 'text-sm'}`}>
      <span
        aria-hidden="true"
        className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${
          isOpen
            ? 'bg-arrels-success-dark'
            : status.kind === 'closed'
              ? 'border-2 border-arrels-ink/60'
              : 'border-2 border-dashed border-arrels-ink/50'
        }`}
      />
      <span>
        <span className={`font-bold ${isOpen ? 'text-arrels-success-dark' : ''}`}>{label}</span>
        {detail && <span> · {detail}</span>}
      </span>
    </p>
  );
}

function WeekSchedule({
  schedule,
  lang,
  today,
  copy,
}: {
  schedule: Schedule;
  lang: Lang;
  today: string;
  copy: { closedDay: string; today: string; allDays24h: string };
}) {
  if (schedule.is24h) {
    return <p className="text-sm text-arrels-ink">{copy.allDays24h}</p>;
  }
  const rows = scheduleDayRows(schedule);
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-md bg-arrels-surface px-3 py-2 text-sm">
      {rows.map(({ day, ranges }) => {
        const isToday = day === today;
        return (
          <React.Fragment key={day}>
            <dt className={isToday ? 'font-bold text-arrels-ink' : 'text-arrels-ink'}>
              {capitalize(DAY_NAMES[lang][day])}
              {isToday && <span className="font-normal"> ({copy.today})</span>}
            </dt>
            <dd
              className={`tabular-nums ${
                isToday ? 'font-bold text-arrels-ink' : ranges.length ? 'text-arrels-ink' : 'text-arrels-muted'
              }`}
            >
              {ranges.length ? ranges.join(', ') : copy.closedDay}
            </dd>
          </React.Fragment>
        );
      })}
    </dl>
  );
}

type ExtraCopy = {
  scheduleLabel: string;
  healthCard: string;
  waitingList: string;
  locations: string;
  socialBadge: string;
  directions: string;
  call: string;
  includes: string;
  closedDay: string;
  today: string;
  allDays24h: string;
  addToPdf: string;
  addedToPdf: string;
  contact: string;
};

const EXTRA_COPY: Record<Lang, ExtraCopy> = {
  es: {
    scheduleLabel: 'Horario',
    healthCard: 'Hace falta tarjeta sanitaria',
    waitingList: 'Puede haber lista de espera',
    locations: 'Dónde encontrarlo',
    socialBadge: 'Servicios sociales',
    directions: 'Cómo llegar',
    call: 'Llamar',
    includes: 'Incluye',
    closedDay: 'Cerrado',
    today: 'hoy',
    allDays24h: 'Abierto 24 horas, todos los días',
    addToPdf: 'Añadir a mi guía impresa (PDF)',
    addedToPdf: 'Añadido a mi guía impresa (PDF)',
    contact: 'Contacto',
  },
  ca: {
    scheduleLabel: 'Horari',
    healthCard: 'Cal targeta sanitària',
    waitingList: 'Pot haver-hi llista d’espera',
    locations: 'On el trobaràs',
    socialBadge: 'Serveis socials',
    directions: 'Com arribar',
    call: 'Trucar',
    includes: 'Inclou',
    closedDay: 'Tancat',
    today: 'avui',
    allDays24h: 'Obert 24 hores, tots els dies',
    addToPdf: 'Afegir a la meva guia impresa (PDF)',
    addedToPdf: 'Afegit a la meva guia impresa (PDF)',
    contact: 'Contacte',
  },
  en: {
    scheduleLabel: 'Opening times',
    healthCard: 'You need a health card',
    waitingList: 'There may be a waiting list',
    locations: 'Where to find it',
    socialBadge: 'Social services',
    directions: 'Directions',
    call: 'Call',
    includes: 'Includes',
    closedDay: 'Closed',
    today: 'today',
    allDays24h: 'Open 24 hours, every day',
    addToPdf: 'Add to my printed guide (PDF)',
    addedToPdf: 'Added to my printed guide (PDF)',
    contact: 'Contact',
  },
};

export function CenterDetailDrawer({
  center,
  lang,
  isSelectedForPdf,
  onToggleSelectForPdf,
  onClose,
  distanceMeters,
}: CenterDetailDrawerProps) {
  const t = UI_TEXT[lang] ?? UI_TEXT.es;
  const extraCopy = EXTRA_COPY[lang] ?? EXTRA_COPY.es;
  const isDesktop = useIsDesktop();
  const now = useNow(Boolean(center));
  const today = getMadridNow(now).day;

  const centerStatus = center
    ? getOpeningStatus(
        center.services.map((s) => s.schedule),
        now
      )
    : null;

  const distanceText =
    typeof distanceMeters === 'number' && Number.isFinite(distanceMeters)
      ? formatDistance(distanceMeters, lang)
      : '';

  const renderService = (service: PublicService, showStatus: boolean, isFirst: boolean) => {
    const categoryLabel = CATEGORY_LABELS[lang][service.category];
    const showName =
      service.name && service.name.trim().toLowerCase() !== categoryLabel.toLowerCase();
    const structured = hasStructuredSchedule(service.schedule);
    const showPets = service.petPolicy !== 'not_allowed' || Boolean(service.petNotes);
    const access: string[] = [APPOINTMENT_POLICY_LABELS[lang][service.appointmentPolicy]];
    if (service.appointmentNotes) access.push(service.appointmentNotes);
    if (service.healthCardRequired === true) access.push(extraCopy.healthCard);
    if (service.waitingList === true) access.push(extraCopy.waitingList);
    if (service.documentationNotes) access.push(service.documentationNotes);

    return (
      <React.Fragment key={service.id}>
        {!isFirst && <Separator className="my-5" />}
        <section aria-labelledby={`svc-${service.id}`} className="space-y-3">
          <div className="flex items-start gap-3">
            <GuideIcon kind={service.category} size={32} />
            <div className="min-w-0 flex-1 space-y-1">
              <h3 id={`svc-${service.id}`} className="text-base font-bold leading-snug text-arrels-ink">
                {categoryLabel}
                {showName && (
                  <span className="block text-sm font-normal text-arrels-dark">{service.name}</span>
                )}
              </h3>
              {showStatus && (
                <StatusLine status={getOpeningStatus(service.schedule, now)} lang={lang} size="sm" />
              )}
            </div>
          </div>

          {service.subServices.length > 0 && (
            <p className="text-sm text-arrels-ink">
              <span className="font-bold">{extraCopy.includes}:</span> {service.subServices.join(', ')}
            </p>
          )}

          <div className="space-y-1.5">
            <h4 className="text-sm font-bold text-arrels-ink">{extraCopy.scheduleLabel}</h4>
            {structured ? (
              <>
                <WeekSchedule schedule={service.schedule} lang={lang} today={today} copy={extraCopy} />
                {service.schedule.exceptionsNote && (
                  <p className="text-sm text-arrels-dark">{service.schedule.exceptionsNote}</p>
                )}
              </>
            ) : (
              <p className="text-sm text-arrels-ink">{formatSchedule(service.schedule, lang)}</p>
            )}
          </div>

          <div className="space-y-1">
            <h4 className="text-sm font-bold text-arrels-ink">{t.accessConditions}</h4>
            <ul className="list-disc space-y-0.5 pl-5 text-sm text-arrels-ink marker:text-arrels-muted">
              {access.map((line, idx) => (
                <li key={`${service.id}-acc-${idx}`}>{line}</li>
              ))}
            </ul>
          </div>

          {service.womenPolicy !== 'none' && (
            <div className="flex items-start gap-2.5 text-sm text-arrels-ink">
              <GuideIcon kind="women" size={24} className="mt-0.5" />
              <div>
                <p>
                  <span className="font-bold">{t.womenSection}:</span>{' '}
                  {WOMEN_POLICY_LABELS[lang][service.womenPolicy]}
                </p>
                {service.womenSchedule && hasStructuredSchedule(service.womenSchedule) && (
                  <p className="text-arrels-dark">{formatSchedule(service.womenSchedule, lang)}</p>
                )}
                {service.womenNotes && <p className="text-arrels-dark">{service.womenNotes}</p>}
              </div>
            </div>
          )}

          {showPets && (
            <div className="flex items-start gap-2.5 text-sm text-arrels-ink">
              <GuideIcon kind="pets" size={24} className="mt-0.5" />
              <div>
                <p>
                  <span className="font-bold">{t.petsSection}:</span>{' '}
                  {PET_POLICY_LABELS[lang][service.petPolicy]}
                </p>
                {service.petSchedule &&
                  service.petPolicy !== 'not_allowed' &&
                  hasStructuredSchedule(service.petSchedule) && (
                    <p className="text-arrels-dark">{formatSchedule(service.petSchedule, lang)}</p>
                  )}
                {service.petNotes && <p className="text-arrels-dark">{service.petNotes}</p>}
              </div>
            </div>
          )}

          {service.locations && service.locations.length > 0 && (
            <div className="space-y-1">
              <h4 className="text-sm font-bold text-arrels-ink">{extraCopy.locations}</h4>
              <ul className="space-y-1.5 text-sm text-arrels-ink">
                {service.locations.map((loc, idx) => (
                  <li key={`${service.id}-loc-${idx}`} className="flex items-start gap-2">
                    <MapPin aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-arrels-muted" />
                    <span>
                      {loc.label && <span className="font-bold">{loc.label}: </span>}
                      {loc.address}
                      {loc.schedule && (
                        <span className="block text-arrels-dark">{formatSchedule(loc.schedule, lang)}</span>
                      )}
                      {loc.notes && <span className="block text-arrels-dark">{loc.notes}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {service.publicNotes && <p className="text-sm text-arrels-dark">{service.publicNotes}</p>}
        </section>
      </React.Fragment>
    );
  };

  return (
    <Sheet
      open={Boolean(center)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent
        side={isDesktop ? 'right' : 'bottom'}
        hideClose
        aria-describedby={undefined}
        className={`gap-0 bg-background p-0 text-arrels-ink ${
          isDesktop ? 'w-[460px] max-w-[100vw]' : 'h-auto max-h-[85dvh] rounded-t-md'
        }`}
      >
        {center && centerStatus && (
          <>
            {/* Cabecera fija: nombre, estado y acciones principales siempre visibles sin hacer scroll */}
            <div className="shrink-0 bg-background">
              {!isDesktop && (
                <div aria-hidden="true" className="flex justify-center pt-2">
                  <span className="h-1 w-9 rounded-sm bg-arrels-ink/20" />
                </div>
              )}

              <header className="flex items-start gap-2 px-4 pt-2 sm:px-5 sm:pt-5">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <SheetTitle className="font-sans text-xl font-bold leading-tight text-arrels-ink">
                    {center.name}
                  </SheetTitle>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-arrels-dark">
                    <span>{getDistrictName(center.district)}</span>
                    {center.socialServicesBlock !== 'none' && (
                      <Badge variant="outline" className="gap-1.5 font-medium text-arrels-ink">
                        <GuideIcon kind="social" size={14} />
                        {extraCopy.socialBadge} · {center.socialServicesBlock}
                      </Badge>
                    )}
                  </div>
                  <StatusLine status={centerStatus} lang={lang} />
                </div>
                <SheetClose asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={t.close}
                    className="-mr-1.5 h-11 w-11 shrink-0 text-arrels-ink"
                  >
                    <X aria-hidden="true" className="h-6 w-6" />
                  </Button>
                </SheetClose>
              </header>

              <div className="flex gap-2 px-4 pb-4 pt-3 sm:px-5">
                <Button asChild size="lg" className="h-12 flex-1 text-base">
                  <a href={resolveDirectionsLink(center)} target="_blank" rel="noopener noreferrer">
                    <Navigation aria-hidden="true" className="h-5 w-5" />
                    <span>{extraCopy.directions}</span>
                  </a>
                </Button>
                {center.publicPhone && (
                  <Button
                    asChild
                    size="lg"
                    variant="outline"
                    className="h-12 flex-1 border-arrels-ink/25 text-base text-arrels-ink"
                  >
                    <a href={telHref(center.publicPhone)}>
                      <Phone aria-hidden="true" className="h-5 w-5" />
                      <span>{extraCopy.call}</span>
                    </a>
                  </Button>
                )}
              </div>
              <Separator />
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain arrels-thin-scroll">
              {/* Dirección y cómo llegar */}
              <div className="space-y-2 px-4 py-4 text-arrels-ink sm:px-5">
                <p className="flex items-start gap-2.5 text-[0.9375rem]">
                  <MapPin aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-arrels-muted" />
                  <span>
                    {center.address}
                    {center.postalCode ? `, ${center.postalCode}` : ''}, {center.city || 'Barcelona'}
                    {distanceText && <span className="text-sm text-arrels-dark"> · {distanceText}</span>}
                  </span>
                </p>
                {center.publicTransport && (
                  <p className="flex items-start gap-2.5 text-sm">
                    <TrainFront aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-arrels-muted" />
                    <span>{center.publicTransport}</span>
                  </p>
                )}
                {center.publicPhone && (
                  <p className="flex items-start gap-2.5 text-sm">
                    <Phone aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-arrels-muted" />
                    <span className="tabular-nums">{center.publicPhone}</span>
                  </p>
                )}
              </div>

              <Separator />

              {/* Servicios */}
              <div className="px-4 py-5 sm:px-5">
                {center.services.map((service, idx) =>
                  renderService(service, center.services.length > 1, idx === 0)
                )}
              </div>

              {/* Secundario: guía impresa y contacto */}
              <div className="space-y-2 border-t border-border bg-arrels-surface px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => onToggleSelectForPdf(center.id)}
                  aria-pressed={isSelectedForPdf}
                  className="h-auto min-h-11 w-full justify-start gap-3 whitespace-normal px-1 text-left text-sm font-normal text-arrels-ink hover:bg-background"
                >
                  <span
                    aria-hidden="true"
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-sm border-2 ${
                      isSelectedForPdf
                        ? 'border-arrels-ink bg-arrels-ink text-white'
                        : 'border-arrels-ink/50 bg-background'
                    }`}
                  >
                    {isSelectedForPdf && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                  </span>
                  <span>{isSelectedForPdf ? extraCopy.addedToPdf : extraCopy.addToPdf}</span>
                </Button>

                {(center.publicEmail || center.publicWebsite) && (
                  <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
                    <span className="sr-only">{extraCopy.contact}:</span>
                    {center.publicEmail && (
                      <a
                        href={`mailto:${center.publicEmail}`}
                        className="inline-flex min-h-11 items-center gap-1.5 break-all rounded-sm text-arrels-ink underline underline-offset-2 hover:text-arrels-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <Mail aria-hidden="true" className="h-4 w-4 shrink-0 text-arrels-muted" />
                        <span>{center.publicEmail}</span>
                      </a>
                    )}
                    {center.publicWebsite && (
                      <a
                        href={center.publicWebsite}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-sm text-arrels-ink underline underline-offset-2 hover:text-arrels-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <Globe aria-hidden="true" className="h-4 w-4 shrink-0 text-arrels-muted" />
                        <span>Web</span>
                      </a>
                    )}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
