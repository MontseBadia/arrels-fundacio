'use client';

import React from 'react';
import type { PublicCenter } from '@/backend/catalog/domain/types';
import { getDistrictName } from '@/backend/shared/domain/value-objects/District';
import type { Lang } from '@/backend/shared/domain/value-objects/Policies';
import {
  formatSchedule,
  isServiceOpenAt,
} from '@/backend/shared/domain/value-objects/Schedule';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import {
  APPOINTMENT_POLICY_LABELS,
  CATEGORY_LABELS,
  PET_POLICY_LABELS,
  UI_TEXT,
  WOMEN_POLICY_LABELS,
} from '@/lib/i18n/translations';
import {
  AlertTriangleIcon,
  CategoryIcon,
  CheckIcon,
  ClockIcon,
  CompassIcon,
  GlobeIcon,
  MailIcon,
  MapPinIcon,
  PetIcon,
  PhoneIcon,
  SlidersIcon,
  TrainIcon,
  WomenIcon,
} from './CategoryIcons';

interface CenterDetailDrawerProps {
  center: PublicCenter | null;
  lang: Lang;
  isSelectedForPdf: boolean;
  onToggleSelectForPdf: (centerId: string) => void;
  onClose: () => void;
}

function resolveGoogleMapsLink(center: PublicCenter): string {
  if (center.googleMapsUrl) return center.googleMapsUrl;
  if (typeof center.latitude === 'number' && typeof center.longitude === 'number') {
    return `https://www.google.com/maps/search/?api=1&query=${center.latitude},${center.longitude}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${center.address}, ${center.city || 'Barcelona'}`
  )}`;
}

export function CenterDetailDrawer({
  center,
  lang,
  isSelectedForPdf,
  onToggleSelectForPdf,
  onClose,
}: CenterDetailDrawerProps) {
  const t = UI_TEXT[lang];

  const extraCopy =
    lang === 'ca'
      ? {
          scheduleLabel: 'Horari',
          healthCard: 'Targeta sanitària necessària',
          locations: 'Ubicacions itinerants',
          socialBadge: 'Serveis Socials',
        }
      : {
          scheduleLabel: 'Horario',
          healthCard: 'Tarjeta sanitaria necesaria',
          locations: 'Ubicaciones itinerantes',
          socialBadge: 'Servicios Sociales',
        };

  return (
    <Sheet
      open={Boolean(center)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent side="right" className="p-0">
        {center && (
          <>
            <SheetHeader>
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <Badge className="rounded bg-arrels-ink text-white hover:bg-arrels-ink">
                  {getDistrictName(center.district)}
                </Badge>
                {center.socialServicesBlock !== 'none' && (
                  <Badge className="rounded bg-arrels-primary text-white">
                    {extraCopy.socialBadge} · {center.socialServicesBlock}
                  </Badge>
                )}
              </div>
              <SheetTitle>{center.name}</SheetTitle>
            </SheetHeader>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5 arrels-thin-scroll">
              {/* Dirección, transporte y acciones */}
              <Card className="bg-muted p-4 space-y-3 text-sm shadow-none">
                <p className="flex items-start gap-2 font-bold text-arrels-ink">
                  <MapPinIcon className="mt-0.5 h-4 w-4 shrink-0 text-arrels-primary" />
                  <span>
                    {center.address}
                    {center.postalCode ? `, ${center.postalCode}` : ''} ·{' '}
                    {center.city || 'Barcelona'}
                  </span>
                </p>

                {center.publicTransport && (
                  <p className="flex items-start gap-2 text-arrels-dark">
                    <TrainIcon className="mt-0.5 h-4 w-4 shrink-0 text-arrels-primary" />
                    <span>
                      <span className="font-bold">{t.transport}:</span> {center.publicTransport}
                    </span>
                  </p>
                )}

                {(center.publicPhone || center.publicEmail || center.publicWebsite) && (
                  <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-arrels-dark">
                    {center.publicPhone && (
                      <a
                        href={`tel:${center.publicPhone.replace(/\s+/g, '')}`}
                        className="inline-flex items-center gap-1.5 underline font-bold text-arrels-primary hover:text-arrels-hover"
                      >
                        <PhoneIcon className="h-3.5 w-3.5" />
                        <span className="tabular-nums">{center.publicPhone}</span>
                      </a>
                    )}
                    {center.publicEmail && (
                      <a
                        href={`mailto:${center.publicEmail}`}
                        className="inline-flex items-center gap-1.5 underline text-arrels-primary hover:text-arrels-hover"
                      >
                        <MailIcon className="h-3.5 w-3.5" />
                        <span>{center.publicEmail}</span>
                      </a>
                    )}
                    {center.publicWebsite && (
                      <a
                        href={center.publicWebsite}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 underline text-arrels-primary hover:text-arrels-hover"
                      >
                        <GlobeIcon className="h-3.5 w-3.5" />
                        <span>Web</span>
                      </a>
                    )}
                  </div>
                )}

                <Separator />

                <div className="flex flex-wrap gap-2.5">
                  <Button asChild size="default">
                    <a href={resolveGoogleMapsLink(center)} target="_blank" rel="noopener noreferrer">
                      <CompassIcon className="h-3.5 w-3.5" />
                      <span>{t.googleMaps}</span>
                    </a>
                  </Button>

                  <Button
                    type="button"
                    variant={isSelectedForPdf ? 'default' : 'outline'}
                    onClick={() => onToggleSelectForPdf(center.id)}
                    aria-pressed={isSelectedForPdf}
                    className={
                      isSelectedForPdf ? 'bg-arrels-ink hover:bg-arrels-dark text-white' : ''
                    }
                  >
                    <CheckIcon className="h-3.5 w-3.5" />
                    <span>{t.selectForPdf}</span>
                  </Button>
                </div>
              </Card>

              {/* Servicios */}
              <div className="space-y-3">
                {center.services.map((service) => {
                  const openState = isServiceOpenAt(service.schedule, new Date());
                  return (
                    <Card key={service.id} className="p-4 space-y-2.5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <h3 className="font-editorial text-base font-bold text-arrels-ink flex items-center gap-2">
                          <CategoryIcon
                            category={service.category}
                            className="h-4 w-4 text-arrels-primary shrink-0"
                          />
                          <span>{CATEGORY_LABELS[lang][service.category]}</span>
                          {service.name &&
                            service.name.toLowerCase() !==
                              CATEGORY_LABELS[lang][service.category].toLowerCase() && (
                              <span className="font-sans text-sm font-normal text-arrels-dark">
                                — {service.name}
                              </span>
                            )}
                        </h3>

                        {openState === true && <Badge variant="success">{t.openNowBadge}</Badge>}
                        {openState === false && <Badge variant="closed">{t.closedNowBadge}</Badge>}
                        {openState === null && (
                          <Badge className="bg-arrels-warning text-white gap-1">
                            <AlertTriangleIcon className="h-3 w-3" />
                            <span>{t.schedulePending}</span>
                          </Badge>
                        )}
                      </div>

                      {service.subServices.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {service.subServices.map((sub, idx) => (
                            <Badge key={`${service.id}-sub-${idx}`} variant="secondary" className="rounded">
                              {sub}
                            </Badge>
                          ))}
                        </div>
                      )}

                      <div className="text-sm space-y-1.5 text-arrels-ink">
                        <p className="flex items-start gap-2">
                          <ClockIcon className="mt-0.5 h-4 w-4 shrink-0 text-arrels-primary" />
                          <span>
                            <span className="font-bold">{extraCopy.scheduleLabel}:</span>{' '}
                            {formatSchedule(service.schedule, lang)}
                          </span>
                        </p>
                        <p className="flex items-start gap-2">
                          <SlidersIcon className="mt-0.5 h-4 w-4 shrink-0 text-arrels-primary" />
                          <span>
                            <span className="font-bold">{t.accessConditions}:</span>{' '}
                            {APPOINTMENT_POLICY_LABELS[lang][service.appointmentPolicy]}
                            {service.appointmentNotes ? ` · ${service.appointmentNotes}` : ''}
                            {service.healthCardRequired === true
                              ? ` · ${extraCopy.healthCard}`
                              : ''}
                            {service.documentationNotes ? ` · ${service.documentationNotes}` : ''}
                          </span>
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-xs">
                        <div className="rounded-lg border border-border bg-secondary/70 px-3 py-2">
                          <p className="flex items-center gap-1.5 font-bold text-arrels-ink">
                            <WomenIcon className="h-3.5 w-3.5 text-arrels-primary" />
                            <span>{t.womenSection}</span>
                          </p>
                          <p className="text-arrels-dark mt-0.5">
                            {WOMEN_POLICY_LABELS[lang][service.womenPolicy]}
                          </p>
                          {service.womenSchedule && service.womenPolicy !== 'none' && (
                            <p className="text-arrels-dark mt-0.5">
                              {formatSchedule(service.womenSchedule, lang)}
                            </p>
                          )}
                          {service.womenNotes && (
                            <p className="text-arrels-dark mt-0.5">{service.womenNotes}</p>
                          )}
                        </div>

                        <div className="rounded-lg border border-border bg-secondary/70 px-3 py-2">
                          <p className="flex items-center gap-1.5 font-bold text-arrels-ink">
                            <PetIcon className="h-3.5 w-3.5 text-arrels-primary" />
                            <span>{t.petsSection}</span>
                          </p>
                          <p className="text-arrels-dark mt-0.5">
                            {PET_POLICY_LABELS[lang][service.petPolicy]}
                          </p>
                          {service.petSchedule && service.petPolicy !== 'not_allowed' && (
                            <p className="text-arrels-dark mt-0.5">
                              {formatSchedule(service.petSchedule, lang)}
                            </p>
                          )}
                          {service.petNotes && (
                            <p className="text-arrels-dark mt-0.5">{service.petNotes}</p>
                          )}
                        </div>
                      </div>

                      {service.locations && service.locations.length > 0 && (
                        <div className="rounded-lg border border-arrels-line bg-muted p-2.5 text-xs space-y-1">
                          <p className="flex items-center gap-1.5 font-bold text-arrels-ink">
                            <MapPinIcon className="h-3.5 w-3.5 text-arrels-primary" />
                            <span>{extraCopy.locations}:</span>
                          </p>
                          {service.locations.map((loc, idx) => (
                            <p key={`${service.id}-loc-${idx}`} className="text-arrels-dark">
                              {loc.label ? `${loc.label}: ` : ''}
                              {loc.address}
                              {loc.schedule ? ` (${formatSchedule(loc.schedule, lang)})` : ''}
                            </p>
                          ))}
                        </div>
                      )}

                      {service.publicNotes && (
                        <p className="text-xs italic text-arrels-dark">{service.publicNotes}</p>
                      )}
                    </Card>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
