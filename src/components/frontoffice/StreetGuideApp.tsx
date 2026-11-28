'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import type { PublicCatalog, PublicCenter } from '@/backend/catalog/domain/types';
import {
  BARCELONA_DISTRICTS,
  getDistrictName,
  type BarcelonaDistrictId,
} from '@/backend/shared/domain/value-objects/District';
import {
  SERVICE_CATEGORIES,
  type Lang,
  type ServiceCategory,
} from '@/backend/shared/domain/value-objects/Policies';
import { formatSchedule } from '@/backend/shared/domain/value-objects/Schedule';
import { ArrelsLogo } from '@/components/shared/ArrelsLogo';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  centerSupportsPets,
  centerSupportsWomen,
  filterPublicCatalog,
  isCenterOpenNow,
} from '@/lib/frontoffice/catalog-filter';
import {
  loadCatalogOffline,
  syncPublicCatalog,
} from '@/lib/frontoffice/offline-store';
import {
  buildFilteredUrl,
  DEFAULT_FILTER_STATE,
  hasActiveFilters,
  parseFiltersFromSearchParams,
  type FrontofficeFilterState,
} from '@/lib/frontoffice/url-filters';
import { CATEGORY_LABELS, UI_TEXT } from '@/lib/i18n/translations';
import {
  CategoryIcon,
  CheckIcon,
  ClockIcon,
  ExternalLinkIcon,
  LinkIcon,
  ListIcon,
  MapIcon,
  MapPinIcon,
  PetIcon,
  PhoneIcon,
  PrinterIcon,
  SearchIcon,
  ShieldIcon,
  SlidersIcon,
  TrainIcon,
  WifiOffIcon,
  WomenIcon,
  XIcon,
} from './CategoryIcons';
import { CenterDetailDrawer } from './CenterDetailDrawer';
import { OfflineBarcelonaMap } from './OfflineBarcelonaMap';
import { OnlineLeafletMap } from './OnlineLeafletMap';
import { PdfDownloadModal } from './PdfDownloadModal';

interface StreetGuideAppProps {
  embedded?: boolean;
}

function formatSyncTimestamp(iso: string | null, lang: Lang): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat(lang === 'ca' ? 'ca-ES' : 'es-ES', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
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

export function StreetGuideApp({ embedded = false }: StreetGuideAppProps) {
  const pathname = usePathname() || (embedded ? '/embed' : '/');
  const searchParams = useSearchParams();

  const [filters, setFilters] = useState<FrontofficeFilterState>(() =>
    parseFiltersFromSearchParams(searchParams?.toString() ?? '')
  );
  const [searchDistrictOpen, setSearchDistrictOpen] = useState<boolean>(false);
  const [pillDistrictOpen, setPillDistrictOpen] = useState<boolean>(false);
  const [socialPopoverOpen, setSocialPopoverOpen] = useState<boolean>(false);

  const [catalog, setCatalog] = useState<PublicCatalog | null>(null);
  const [syncedAt, setSyncedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncError, setSyncError] = useState(false);

  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [activeCenter, setActiveCenter] = useState<PublicCenter | null>(null);
  const [pdfModalOpen, setPdfModalOpen] = useState<boolean>(false);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [nowTick, setNowTick] = useState<Date>(() => new Date());

  // Sincronización con navegación del historial (atrás/adelante)
  useEffect(() => {
    const onPopState = () => {
      setFilters(parseFiltersFromSearchParams(window.location.search));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Actualizar atributo lang del documento
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = filters.lang;
    }
  }, [filters.lang]);

  // Estado online/offline + registro Service Worker
  useEffect(() => {
    if (typeof window === 'undefined') return;
    setIsOnline(window.navigator.onLine);

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    if ('serviceWorker' in window.navigator) {
      window.navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    }

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Recalcular "Abierto ahora" localmente cada minuto
  useEffect(() => {
    const timer = window.setInterval(() => setNowTick(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  // Carga local-first: IndexedDB inmediato + sincronización en red si hay conexión
  useEffect(() => {
    let active = true;

    async function bootstrapCatalog() {
      const cached = await loadCatalogOffline();
      if (active && cached) {
        setCatalog(cached.catalog);
        setSyncedAt(cached.syncedAt);
        setLoading(false);
      }

      try {
        const { snapshot } = await syncPublicCatalog();
        if (active) {
          setCatalog(snapshot.catalog);
          setSyncedAt(snapshot.syncedAt);
          setSyncError(false);
          setLoading(false);
        }
      } catch {
        if (active) {
          if (!cached) {
            setSyncError(true);
          }
          setLoading(false);
        }
      }
    }

    bootstrapCatalog();
    return () => {
      active = false;
    };
  }, [isOnline]);

  const updateFilters = useCallback(
    (updater: (prev: FrontofficeFilterState) => FrontofficeFilterState) => {
      setFilters((prev) => {
        const next = updater(prev);
        if (typeof window !== 'undefined') {
          const nextUrl = buildFilteredUrl(pathname, next);
          window.history.replaceState(null, '', nextUrl);
        }
        return next;
      });
    },
    [pathname]
  );

  const toggleDistrict = useCallback(
    (id: BarcelonaDistrictId) => {
      updateFilters((prev) => ({
        ...prev,
        districts: prev.districts.includes(id)
          ? prev.districts.filter((d) => d !== id)
          : [...prev.districts, id],
      }));
    },
    [updateFilters]
  );

  const selectSingleCategory = useCallback(
    (cat: ServiceCategory | 'all') => {
      updateFilters((prev) => {
        if (cat === 'all') {
          return { ...prev, services: [] };
        }
        const alreadyOnly = prev.services.length === 1 && prev.services[0] === cat;
        return {
          ...prev,
          services: alreadyOnly ? [] : [cat],
        };
      });
    },
    [updateFilters]
  );

  const toggleSelectedForPdf = useCallback(
    (centerId: string) => {
      updateFilters((prev) => ({
        ...prev,
        selected: prev.selected.includes(centerId)
          ? prev.selected.filter((id) => id !== centerId)
          : [...prev.selected, centerId],
      }));
    },
    [updateFilters]
  );

  const clearAllFilters = useCallback(() => {
    updateFilters((prev) => ({
      ...DEFAULT_FILTER_STATE,
      lang: prev.lang,
      view: prev.view,
      selected: prev.selected,
    }));
  }, [updateFilters]);

  const handleCopyLink = useCallback(async () => {
    if (typeof window === 'undefined') return;
    const url = window.location.href;
    try {
      await window.navigator.clipboard.writeText(url);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      setCopiedLink(false);
    }
  }, []);

  const lang = filters.lang;
  const t = UI_TEXT[lang];

  const filtered = useMemo(
    () => filterPublicCatalog(catalog, filters, nowTick),
    [catalog, filters, nowTick]
  );

  const selectedSet = useMemo(() => new Set(filters.selected), [filters.selected]);
  const filtersActive = useMemo(() => hasActiveFilters(filters), [filters]);
  const useOfflineMap = !isOnline;

  const extraCopy =
    lang === 'ca'
      ? {
          syncedLabel: 'Actualitzat',
          loadingText: 'Carregant guia de recursos...',
          errorOfflineEmpty:
            'No s’han pogut carregar les dades sense connexió prèvia. Connecta’t un moment per sincronitzar la guia al dispositiu.',
          womenTag: 'Dones',
          petsTag: 'Mascotes',
          viewDetails: 'Veure fitxa',
          selectedPdfCount: 'per a PDF',
          whatLookingFor: 'QUÈ CERQUES?',
          whereLabel: 'A QUIN DISTRICTE?',
          allBarcelona: 'Barcelona (tots els districtes)',
          allTab: 'Tots',
          districtsCount: 'Districtes',
          clearDistricts: 'Tots els districtes',
          searchBtnLabel: 'Cercar recursos',
          socialPillLabel: 'Serveis Socials (SIS · SAIER · CUESB)',
        }
      : {
          syncedLabel: 'Actualizado',
          loadingText: 'Cargando guía de recursos...',
          errorOfflineEmpty:
            'No se han podido cargar los datos sin sincronización previa. Conéctate un momento para guardar la guía en el dispositivo.',
          womenTag: 'Mujeres',
          petsTag: 'Mascotas',
          viewDetails: 'Ver ficha',
          selectedPdfCount: 'para PDF',
          whatLookingFor: '¿QUÉ BUSCAS?',
          whereLabel: '¿EN QUÉ DISTRITO?',
          allBarcelona: 'Barcelona (todos los distritos)',
          allTab: 'Todos',
          districtsCount: 'Distritos',
          clearDistricts: 'Todos los distritos',
          searchBtnLabel: 'Buscar recursos',
          socialPillLabel: 'Servicios Sociales (SIS · SAIER · CUESB)',
        };

  const districtDisplayValue =
    filters.districts.length === 0
      ? extraCopy.allBarcelona
      : filters.districts.length === 1
        ? getDistrictName(filters.districts[0])
        : `${filters.districts.length} ${extraCopy.districtsCount.toLowerCase()}`;

  const renderDistrictPopoverBody = () => (
    <>
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-arrels-ink">{t.districtsLabel}</span>
        {filters.districts.length > 0 && (
          <Button
            type="button"
            variant="link"
            size="sm"
            onClick={() => updateFilters((prev) => ({ ...prev, districts: [] }))}
            className="h-auto p-0 text-xs font-bold"
          >
            {extraCopy.clearDistricts}
          </Button>
        )}
      </div>
      <div className="grid grid-cols-1 gap-1 max-h-64 overflow-y-auto arrels-thin-scroll">
        {BARCELONA_DISTRICTS.map((district) => {
          const active = filters.districts.includes(district.id);
          return (
            <Button
              key={district.id}
              type="button"
              variant={active ? 'default' : 'ghost'}
              size="sm"
              aria-pressed={active}
              onClick={() => toggleDistrict(district.id)}
              className="h-auto w-full justify-between px-2.5 py-2 text-left text-xs font-bold"
            >
              <span>{district.name}</span>
              {active && <CheckIcon className="h-3.5 w-3.5" />}
            </Button>
          );
        })}
      </div>
    </>
  );

  // Trigger compacto de Servicios Sociales anclado en la barra del mapa (sin ocupar espacio en pantalla)
  const renderSocialServicesPinTrigger = () => (
    <div data-testid="social-services-block">
      <Popover open={socialPopoverOpen} onOpenChange={setSocialPopoverOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 rounded-full border-border bg-white px-2.5 text-xs text-arrels-ink hover:border-primary"
          >
            <ShieldIcon className="h-3.5 w-3.5 text-primary" />
            <span>{extraCopy.socialPillLabel}</span>
            <span className="tabular-nums rounded-full bg-primary px-1.5 py-0.5 text-xs leading-none text-white">
              {filtered.socialServices.length || 3}
            </span>
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-80 sm:w-96 p-3">
          <div className="space-y-2">
            <div>
              <p className="font-editorial text-sm font-bold text-arrels-ink">
                {t.socialServicesTitle}
              </p>
              <p className="text-xs text-arrels-dark">{t.socialServicesSubtitle}</p>
            </div>
            {filtered.socialServices.length > 0 ? (
              <div className="max-h-64 space-y-1.5 overflow-y-auto arrels-thin-scroll pr-1">
                {filtered.socialServices.map((center) => (
                  <Button
                    key={center.id}
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setSocialPopoverOpen(false);
                      setActiveCenter(center);
                    }}
                    className="h-auto w-full flex-col items-stretch rounded-xl border-border bg-secondary/45 px-3 py-2 text-left text-xs font-normal whitespace-normal hover:border-primary hover:bg-secondary"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Badge className="rounded px-1.5 py-0.5 text-xs">
                        {center.socialServicesBlock}
                      </Badge>
                      <span className="text-xs font-bold text-arrels-dark">
                        {getDistrictName(center.district)}
                      </span>
                    </div>
                    <p className="mt-1 font-bold text-arrels-ink leading-snug">{center.name}</p>
                    <p className="text-xs text-arrels-dark">
                      {center.address}
                      {center.publicPhone ? ` · ${center.publicPhone}` : ''}
                    </p>
                  </Button>
                ))}
              </div>
            ) : (
              <p className="text-xs font-bold text-arrels-dark">
                CUESB (24h): 900 703 030 · SIS · SAIER
              </p>
            )}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      {/* Cabecera superior limpia estilo Soliguia */}
      <header className="border-b border-border/80 bg-background py-2">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <ArrelsLogo compact={embedded} />
            <h1 className="hidden sm:block font-editorial text-base font-bold text-arrels-ink truncate">
              {t.appTitle}
            </h1>
            <Badge
              variant="secondary"
              className="hidden lg:inline-flex px-2.5 py-0.5 text-xs text-primary"
            >
              {t.slogan}
            </Badge>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {/* Indicador compacto de conexión / última sincronización */}
            <div
              role="status"
              aria-live="polite"
              data-testid="connection-status-bar"
              title={`${extraCopy.syncedLabel}: ${formatSyncTimestamp(syncedAt, lang)}`}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold ${
                isOnline
                  ? 'border-arrels-line bg-muted text-arrels-dark'
                  : 'border-arrels-warning bg-amber-50 text-arrels-ink'
              }`}
            >
              {isOnline ? (
                <>
                  <span
                    aria-hidden="true"
                    className="inline-block h-2 w-2 rounded-full bg-arrels-success"
                  />
                  <span>{t.onlineSynced}</span>
                  <span className="hidden xl:inline font-normal text-muted-foreground">
                    · {formatSyncTimestamp(syncedAt, lang)}
                  </span>
                </>
              ) : (
                <>
                  <WifiOffIcon className="h-3.5 w-3.5 text-arrels-warning" />
                  <span>{t.offlineBanner}</span>
                </>
              )}
            </div>

            {/* Selector de idioma ES | CA */}
            <div
              className="inline-flex rounded-lg border border-border bg-background p-0.5"
              role="group"
              aria-label="Idioma"
            >
              {(['es', 'ca'] as Lang[]).map((code) => (
                <Button
                  key={code}
                  type="button"
                  variant={lang === code ? 'default' : 'ghost'}
                  size="sm"
                  onClick={() => updateFilters((prev) => ({ ...prev, lang: code }))}
                  aria-pressed={lang === code}
                  className="h-7 rounded-md px-2.5 py-1 text-xs font-bold uppercase"
                >
                  {code}
                </Button>
              ))}
            </div>

            <Button type="button" size="sm" onClick={() => setPdfModalOpen(true)}>
              <PrinterIcon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t.downloadPdf}</span>
              <span className="sm:hidden">PDF</span>
              {filters.selected.length > 0 && (
                <span className="tabular-nums rounded-full bg-background text-primary px-1.5 py-0.5 text-xs leading-none">
                  {filters.selected.length}
                </span>
              )}
            </Button>

            {!embedded && (
              <Button asChild variant="outline" size="sm">
                <Link href="/backoffice">{t.backofficeLink}</Link>
              </Button>
            )}
          </div>
        </div>
      </header>

      {/* Buscador dual compacto + Pestañas horizontales de categoría */}
      <section aria-label={t.filtersTitle}>
        <div className="bg-gradient-to-r from-[#3D0E02] via-[#581402] to-[#7D1D03] px-4 sm:px-6 py-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setSearchDistrictOpen(false);
            }}
            className="mx-auto w-full max-w-5xl flex flex-col sm:flex-row items-stretch gap-2"
          >
            <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 rounded-xl bg-white shadow-[0_8px_22px_rgba(29,29,27,0.18)] divide-y sm:divide-y-0 sm:divide-x divide-border/70">
              {/* Campo 1: Qué buscas */}
              <div className="relative flex flex-col justify-center px-3.5 py-1.5">
                <Label
                  htmlFor="frontoffice-search"
                  className="text-xs font-bold tracking-wide text-arrels-dark"
                >
                  {extraCopy.whatLookingFor}
                </Label>
                <div className="flex items-center gap-2">
                  <SearchIcon className="h-4 w-4 shrink-0 text-primary" />
                  <Input
                    id="frontoffice-search"
                    type="search"
                    value={filters.q}
                    onChange={(e) => updateFilters((prev) => ({ ...prev, q: e.target.value }))}
                    placeholder={t.searchPlaceholder}
                    className="h-7 border-0 bg-transparent px-0 py-0 text-sm shadow-none focus-visible:ring-0"
                  />
                  {filters.q && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => updateFilters((prev) => ({ ...prev, q: '' }))}
                      aria-label={t.clearFilters}
                      className="h-6 w-6 rounded p-0.5 text-muted-foreground hover:text-primary"
                    >
                      <XIcon className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </div>

              {/* Campo 2: Distrito */}
              <div className="relative flex flex-col justify-center px-3.5 py-1.5">
                <span className="text-xs font-bold tracking-wide text-arrels-dark">
                  {extraCopy.whereLabel}
                </span>
                <Popover open={searchDistrictOpen} onOpenChange={setSearchDistrictOpen}>
                  <div className="flex items-center justify-between gap-2">
                    <PopoverTrigger asChild>
                      <Button
                        type="button"
                        variant="ghost"
                        className="h-7 flex-1 justify-start px-0 text-left text-sm font-bold text-arrels-ink truncate hover:bg-transparent hover:text-primary"
                      >
                        {districtDisplayValue}
                      </Button>
                    </PopoverTrigger>
                    {filters.districts.length > 0 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => updateFilters((prev) => ({ ...prev, districts: [] }))}
                        aria-label={extraCopy.clearDistricts}
                        className="h-6 w-6 rounded p-0.5 text-muted-foreground hover:text-primary"
                      >
                        <XIcon className="h-3.5 w-3.5" />
                      </Button>
                    )}
                    <PopoverTrigger asChild>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={t.districtsLabel}
                        className="h-7 w-7 rounded p-1 text-primary hover:bg-secondary"
                      >
                        <MapPinIcon className="h-4 w-4" />
                      </Button>
                    </PopoverTrigger>
                  </div>
                  <PopoverContent align="end" aria-label={t.districtsLabel}>
                    {renderDistrictPopoverBody()}
                  </PopoverContent>
                </Popover>
              </div>
            </div>

            <Button
              type="submit"
              size="lg"
              aria-label={extraCopy.searchBtnLabel}
              className="h-auto rounded-xl px-4 py-2.5 shadow-[0_6px_16px_rgba(72,17,2,0.35)] sm:w-12"
            >
              <SearchIcon className="h-5 w-5" />
              <span className="sm:hidden">{extraCopy.searchBtnLabel}</span>
            </Button>
          </form>
        </div>

        {/* Pestañas horizontales por categoría */}
        <nav aria-label={t.servicesLabel} className="border-b border-border/80 bg-background">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 flex items-center gap-1 overflow-x-auto arrels-thin-scroll">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => selectSingleCategory('all')}
              aria-pressed={filters.services.length === 0}
              className={`h-auto shrink-0 rounded-none border-b-2 px-2.5 py-2.5 text-xs font-bold whitespace-nowrap hover:bg-transparent ${
                filters.services.length === 0
                  ? 'border-primary text-primary'
                  : 'border-transparent text-arrels-dark hover:text-arrels-ink'
              }`}
            >
              {extraCopy.allTab}
            </Button>

            {SERVICE_CATEGORIES.map((cat) => {
              const active = filters.services.includes(cat);
              return (
                <Button
                  key={cat}
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => selectSingleCategory(cat)}
                  aria-pressed={active}
                  className={`h-auto shrink-0 rounded-none border-b-2 px-2.5 py-2.5 text-xs font-bold whitespace-nowrap hover:bg-transparent ${
                    active
                      ? 'border-primary text-primary'
                      : 'border-transparent text-arrels-dark hover:text-arrels-ink'
                  }`}
                >
                  {CATEGORY_LABELS[lang][cat]}
                </Button>
              );
            })}
          </div>
        </nav>
      </section>

      {/* Contenido principal: prioridad absoluta al mapa */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 sm:px-6 py-3.5 space-y-3">
        {/* Barra única: filtros rápidos + conteo + selector Mapa / Lista */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={filters.openNow ? 'default' : 'outline'}
              aria-pressed={filters.openNow}
              onClick={() => updateFilters((prev) => ({ ...prev, openNow: !prev.openNow }))}
              className={`h-8 rounded-full px-3 ${
                filters.openNow
                  ? 'border-arrels-success-dark bg-arrels-success-dark hover:bg-arrels-success-dark/90'
                  : ''
              }`}
            >
              <ClockIcon className="h-3.5 w-3.5" />
              <span>{t.openNowFilter}</span>
            </Button>

            <Button
              type="button"
              size="sm"
              variant={filters.women ? 'default' : 'outline'}
              aria-pressed={filters.women}
              onClick={() => updateFilters((prev) => ({ ...prev, women: !prev.women }))}
              className="h-8 rounded-full px-3"
            >
              <WomenIcon className="h-3.5 w-3.5" />
              <span>{t.womenFilter}</span>
            </Button>

            <Button
              type="button"
              size="sm"
              variant={filters.pets ? 'default' : 'outline'}
              aria-pressed={filters.pets}
              onClick={() => updateFilters((prev) => ({ ...prev, pets: !prev.pets }))}
              className="h-8 rounded-full px-3"
            >
              <PetIcon className="h-3.5 w-3.5" />
              <span>{t.petsFilter}</span>
            </Button>

            <Popover open={pillDistrictOpen} onOpenChange={setPillDistrictOpen}>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  size="sm"
                  variant={filters.districts.length > 0 ? 'default' : 'outline'}
                  className={`h-8 rounded-full px-3 ${
                    filters.districts.length > 0 ? 'bg-arrels-ink hover:bg-arrels-dark' : ''
                  }`}
                >
                  <SlidersIcon className="h-3.5 w-3.5" />
                  <span>
                    {extraCopy.districtsCount}
                    {filters.districts.length > 0 ? ` (${filters.districts.length})` : ''}
                  </span>
                </Button>
              </PopoverTrigger>
              <PopoverContent align="start" aria-label={t.districtsLabel}>
                {renderDistrictPopoverBody()}
              </PopoverContent>
            </Popover>

            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleCopyLink}
              className="h-8 rounded-full px-3"
            >
              <LinkIcon className="h-3.5 w-3.5" />
              <span>{copiedLink ? t.linkCopied : t.copyLink}</span>
            </Button>

            {filtersActive && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={clearAllFilters}
                className="h-8 rounded-full px-3 text-primary hover:bg-primary hover:text-primary-foreground"
              >
                <XIcon className="h-3.5 w-3.5" />
                <span>{t.clearFilters}</span>
              </Button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {filters.view === 'list' && renderSocialServicesPinTrigger()}

            <p className="text-xs sm:text-sm font-bold text-arrels-ink">
              <span className="tabular-nums text-primary text-sm sm:text-base">
                {filtered.centers.length}
              </span>{' '}
              {t.resultsCount}
            </p>

            {filters.selected.length > 0 && (
              <Badge className="tabular-nums bg-arrels-ink text-white text-xs">
                {filters.selected.length} {extraCopy.selectedPdfCount}
              </Badge>
            )}

            <div
              className="inline-flex rounded-xl border border-border bg-background p-0.5"
              role="group"
              aria-label="Vista"
            >
              <Button
                type="button"
                variant={filters.view === 'map' ? 'default' : 'ghost'}
                size="sm"
                aria-pressed={filters.view === 'map'}
                onClick={() => updateFilters((prev) => ({ ...prev, view: 'map' }))}
                className="h-8 rounded-lg px-3 py-1.5 text-xs font-bold"
              >
                <MapIcon className="h-3.5 w-3.5" />
                <span>{t.mapView}</span>
              </Button>
              <Button
                type="button"
                variant={filters.view === 'list' ? 'default' : 'ghost'}
                size="sm"
                aria-pressed={filters.view === 'list'}
                onClick={() => updateFilters((prev) => ({ ...prev, view: 'list' }))}
                className="h-8 rounded-lg px-3 py-1.5 text-xs font-bold"
              >
                <ListIcon className="h-3.5 w-3.5" />
                <span>{t.listView}</span>
              </Button>
            </div>
          </div>
        </div>

        {/* Estado de carga / error sin cache */}
        {loading && !catalog && (
          <Card className="bg-muted p-8 text-center text-sm font-bold text-arrels-dark shadow-none">
            {extraCopy.loadingText}
          </Card>
        )}

        {syncError && !catalog && (
          <div
            role="alert"
            className="rounded-2xl border-2 border-arrels-warning bg-amber-50 p-6 text-center text-sm font-bold text-arrels-ink"
          >
            {extraCopy.errorOfflineEmpty}
          </div>
        )}

        {/* Modo Mapa: mapa completo protagonista (con SIS/SAIER/CUESB fijados en el mapa) */}
        {catalog && filters.view === 'map' && (
          <div className="w-full">
            {useOfflineMap ? (
              <OfflineBarcelonaMap
                centers={filtered.centers}
                socialServices={filtered.socialServices}
                activeCenterId={activeCenter?.id ?? null}
                selectedForPdfIds={selectedSet}
                lang={lang}
                headerExtra={renderSocialServicesPinTrigger()}
                onSelectCenter={(c) => setActiveCenter(c)}
              />
            ) : (
              <OnlineLeafletMap
                centers={filtered.centers}
                socialServices={filtered.socialServices}
                activeCenterId={activeCenter?.id ?? null}
                selectedForPdfIds={selectedSet}
                lang={lang}
                headerExtra={renderSocialServicesPinTrigger()}
                onSelectCenter={(c) => setActiveCenter(c)}
              />
            )}
          </div>
        )}

        {/* Modo Lista: cards compactas */}
        {catalog && filters.view === 'list' && (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {filtered.centers.length === 0 ? (
              <Card className="col-span-full bg-muted p-6 text-sm font-bold text-arrels-dark shadow-none">
                {t.noResults}
              </Card>
            ) : (
              filtered.centers.map((center, index) => {
                const num = index + 1;
                const openState = isCenterOpenNow(center, nowTick);
                const hasWomen = centerSupportsWomen(center);
                const hasPets = centerSupportsPets(center);
                const isPdfSelected = selectedSet.has(center.id);
                const primarySchedule =
                  center.services.length > 0
                    ? formatSchedule(center.services[0].schedule, lang)
                    : null;

                return (
                  <Card
                    key={center.id}
                    className={`flex flex-col justify-between overflow-hidden transition-shadow hover:shadow-md ${
                      activeCenter?.id === center.id ? 'border-2 border-primary' : 'border-border'
                    }`}
                  >
                    <div>
                      <CardHeader className="bg-[#481102] px-4 py-3 text-white space-y-2">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <span className="tabular-nums mt-0.5 inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-white/15 px-1.5 text-xs font-bold text-white">
                            {num}
                          </span>
                          <div className="min-w-0">
                            <CardTitle className="text-base text-white leading-snug">
                              {center.name}
                            </CardTitle>
                            <p className="text-pretty mt-0.5 text-xs text-[#FAF3F0]/90">
                              {center.address} · {getDistrictName(center.district)}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {openState === true && (
                            <Badge variant="success" className="gap-1 text-xs">
                              <span
                                aria-hidden="true"
                                className="h-1.5 w-1.5 rounded-full bg-[#155724]"
                              />
                              <span>{t.openNowBadge}</span>
                            </Badge>
                          )}
                          {openState === false && (
                            <Badge variant="closed" className="gap-1 text-xs">
                              <span
                                aria-hidden="true"
                                className="h-1.5 w-1.5 rounded-full bg-[#8A2003]"
                              />
                              <span>{t.closedNowBadge}</span>
                            </Badge>
                          )}
                          {hasWomen && (
                            <Badge className="border-transparent bg-white/15 text-white gap-1 text-xs">
                              <WomenIcon className="h-3 w-3" />
                              <span>{extraCopy.womenTag}</span>
                            </Badge>
                          )}
                          {hasPets && (
                            <Badge className="border-transparent bg-white/15 text-white gap-1 text-xs">
                              <PetIcon className="h-3 w-3" />
                              <span>{extraCopy.petsTag}</span>
                            </Badge>
                          )}
                        </div>
                      </CardHeader>

                      <CardContent className="space-y-2.5 px-4 py-3">
                        {(primarySchedule || center.publicTransport) && (
                          <div className="space-y-1">
                            {primarySchedule && (
                              <p className="text-pretty flex items-start gap-2 text-xs text-arrels-dark">
                                <ClockIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                                <span className="line-clamp-1">{primarySchedule}</span>
                              </p>
                            )}
                            {center.publicTransport && (
                              <p className="text-pretty flex items-start gap-2 text-xs text-arrels-dark">
                                <TrainIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                                <span className="line-clamp-1">{center.publicTransport}</span>
                              </p>
                            )}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5">
                          {center.services.slice(0, 4).map((srv) => (
                            <span
                              key={srv.id}
                              className="inline-flex items-center gap-1.5 text-xs font-bold text-arrels-ink"
                            >
                              <CategoryIcon
                                category={srv.category}
                                className="h-3.5 w-3.5 shrink-0 text-[#481102]"
                              />
                              <span>{CATEGORY_LABELS[lang][srv.category]}</span>
                            </span>
                          ))}
                          {center.services.length > 4 && (
                            <span className="tabular-nums text-xs font-bold text-primary">
                              +{center.services.length - 4}
                            </span>
                          )}
                        </div>
                      </CardContent>
                    </div>

                    <CardFooter className="flex-wrap justify-between gap-2 border-t border-border/60 bg-[#FAF3F0]/40 px-4 py-2.5">
                      <Label className="inline-flex items-center gap-2 text-xs font-bold text-arrels-dark cursor-pointer">
                        <Checkbox
                          checked={isPdfSelected}
                          onCheckedChange={() => toggleSelectedForPdf(center.id)}
                        />
                        <span>{t.selectForPdf}</span>
                      </Label>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {center.publicPhone ? (
                          <Button asChild variant="outline" size="sm" className="h-8">
                            <a href={`tel:${center.publicPhone.replace(/\s+/g, '')}`}>
                              <PhoneIcon className="h-3.5 w-3.5 text-primary" />
                              <span className="tabular-nums">{center.publicPhone}</span>
                            </a>
                          </Button>
                        ) : (
                          <Button asChild variant="outline" size="sm" className="h-8">
                            <a
                              href={resolveGoogleMapsLink(center)}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              <ExternalLinkIcon className="h-3.5 w-3.5 text-primary" />
                              <span>Maps</span>
                            </a>
                          </Button>
                        )}

                        <Button
                          type="button"
                          size="sm"
                          className="h-8"
                          onClick={() => setActiveCenter(center)}
                        >
                          {extraCopy.viewDetails}
                        </Button>
                      </div>
                    </CardFooter>
                  </Card>
                );
              })
            )}
          </div>
        )}
      </main>

      <CenterDetailDrawer
        center={activeCenter}
        lang={lang}
        isSelectedForPdf={activeCenter ? selectedSet.has(activeCenter.id) : false}
        onToggleSelectForPdf={toggleSelectedForPdf}
        onClose={() => setActiveCenter(null)}
      />

      <PdfDownloadModal
        isOpen={pdfModalOpen}
        isOnline={isOnline}
        filterState={filters}
        allCenters={catalog?.centers ?? []}
        filteredCount={filtered.centers.length}
        onToggleSelectForPdf={toggleSelectedForPdf}
        onClose={() => setPdfModalOpen(false)}
      />
    </div>
  );
}
