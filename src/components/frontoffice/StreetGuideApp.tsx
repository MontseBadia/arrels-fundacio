'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import {
  Check,
  ChevronDown,
  CloudCheck,
  CloudDownload,
  Link2,
  List,
  LocateFixed,
  Loader2,
  MapPin,
  Phone,
  Printer,
  Search,
  ShieldCheck,
  WifiOff,
  X,
} from 'lucide-react';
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
import { ArrelsLogo } from '@/components/shared/ArrelsLogo';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Separator } from '@/components/ui/separator';
import { Toggle } from '@/components/ui/toggle';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import {
  centerSupportsPets,
  centerSupportsWomen,
  filterPublicCatalog,
  isCenterOpenNow,
} from '@/lib/frontoffice/catalog-filter';
import {
  cacheLoadedAssets,
  downloadOfflineMap,
  getOfflineMapStatus,
  registerServiceWorker,
  requestPersistentStorage,
} from '@/lib/frontoffice/offline-assets';
import { loadCatalogOffline, syncPublicCatalog } from '@/lib/frontoffice/offline-store';
import { describeOpeningStatus, getOpeningStatus } from '@/lib/frontoffice/opening-status';
import {
  buildFilteredUrl,
  clearAllFilters as resetFilters,
  clearFilter,
  countActiveFilters,
  hasActiveFilters,
  toggleFilterValue,
  parseFiltersFromSearchParams,
  type FrontofficeFilterState,
} from '@/lib/frontoffice/url-filters';
import { CATEGORY_LABELS } from '@/lib/i18n/translations';
import { GUIDE_TEXT } from '@/lib/i18n/guide-text';
import { cn } from '@/lib/utils';
import { CenterDetailDrawer } from './CenterDetailDrawer';
import { GuideIcon } from './GuideIcon';
import { GuideMap } from './GuideMap';
import { LanguageSwitcher } from './LanguageSwitcher';
import { PdfDownloadModal } from './PdfDownloadModal';

interface StreetGuideAppProps {
  embedded?: boolean;
}

type LatLng = { lat: number; lng: number };
type GeoState = 'idle' | 'locating' | 'denied';
type OfflineState =
  | { kind: 'unknown' }
  | { kind: 'saving'; pct: number }
  | { kind: 'ready' }
  | { kind: 'partial' };

type GuideCopy = (typeof GUIDE_TEXT)[keyof typeof GUIDE_TEXT];

/** true en escritorio (≥1024px). Se monta UN solo mapa según el breakpoint. */
function useIsDesktop(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia('(min-width: 1024px)');
      mq.addEventListener('change', cb);
      return () => mq.removeEventListener('change', cb);
    },
    () => window.matchMedia('(min-width: 1024px)').matches,
    () => false
  );
}

/** Distancia en metros (Haversine). Sólo en el dispositivo: la ubicación nunca sale de él. */
function distanceMeters(a: LatLng, b: LatLng): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

const LANG_STORAGE_KEY = 'arrels-guide-lang';
const LOCALE: Record<Lang, string> = { es: 'es-ES', ca: 'ca-ES', en: 'en-GB' };

function formatDate(iso: string | null, lang: Lang): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat(LOCALE[lang] ?? 'es-ES', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

function primaryCategory(center: PublicCenter, active: readonly ServiceCategory[]): ServiceCategory {
  const match = active.find((cat) => center.services.some((s) => s.category === cat));
  return match ?? center.services[0]?.category ?? 'otros';
}

function shouldAutoSaveMap(): boolean {
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return navigator.onLine && !conn?.saveData;
}

// ---------------------------------------------------------------------------
// Fila de resultado (lista de escritorio y cajón de lista en móvil)
// ---------------------------------------------------------------------------

interface ResultRowProps {
  center: PublicCenter;
  open: boolean | null;
  distance: number | null;
  active: boolean;
  activeCategories: readonly ServiceCategory[];
  lang: Lang;
  g: GuideCopy;
  now: Date;
  onSelect: (c: PublicCenter) => void;
}

function ResultRow({ center, open, distance, active, activeCategories, lang, g, now, onSelect }: ResultRowProps) {
  const status = describeOpeningStatus(
    getOpeningStatus(
      center.services.map((s) => s.schedule),
      now
    ),
    lang
  );
  const cats = Array.from(new Set(center.services.map((s) => s.category)));
  const tags = [
    ...cats.map((c) => CATEGORY_LABELS[lang][c]),
    centerSupportsWomen(center) ? g.women : null,
    centerSupportsPets(center) ? g.pets : null,
  ].filter(Boolean);

  return (
    <button
      type="button"
      onClick={() => onSelect(center)}
      className={cn(
        'flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-muted focus-visible:bg-muted',
        active && 'bg-secondary'
      )}
    >
      <GuideIcon kind={primaryCategory(center, activeCategories)} size={30} className="mt-0.5" />
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold leading-snug text-foreground">{center.name}</span>
        <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[13px]">
          {open === true ? (
            <span className="inline-flex items-center gap-1.5 font-semibold text-arrels-success-dark">
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-arrels-success-dark" />
              {g.open}
            </span>
          ) : open === false ? (
            <span className="font-semibold text-arrels-dark">{g.closed}</span>
          ) : (
            <span className="text-muted-foreground">{g.unknownHours}</span>
          )}
          {open !== null && status.detail && <span className="text-arrels-dark">· {status.detail}</span>}
          {distance !== null && <span className="font-semibold text-foreground">· {g.away(distance)}</span>}
        </span>
        <span className="mt-0.5 block truncate text-[13px] text-arrels-dark">
          {center.address} · {getDistrictName(center.district)}
        </span>
        <span className="mt-0.5 block truncate text-xs text-muted-foreground">{tags.join(' · ')}</span>
      </span>
    </button>
  );
}

// ---------------------------------------------------------------------------

export function StreetGuideApp({ embedded = false }: StreetGuideAppProps) {
  const pathname = usePathname() || (embedded ? '/embed' : '/');
  const searchParams = useSearchParams();
  const isDesktop = useIsDesktop();
  const initialUrlHasLang = useRef<boolean>(searchParams?.has('lang') ?? false);

  const [filters, setFilters] = useState<FrontofficeFilterState>(() =>
    parseFiltersFromSearchParams(searchParams?.toString() ?? '')
  );
  const [catalog, setCatalog] = useState<PublicCatalog | null>(null);
  const [syncedAt, setSyncedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncError, setSyncError] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [swReady, setSwReady] = useState(false);
  const [activeCenter, setActiveCenter] = useState<PublicCenter | null>(null);
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [socialOpen, setSocialOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [nowTick, setNowTick] = useState<Date>(() => new Date());
  const [userLocation, setUserLocation] = useState<LatLng | null>(null);
  const [geoState, setGeoState] = useState<GeoState>('idle');
  const [offline, setOffline] = useState<OfflineState>({ kind: 'unknown' });

  const lang = filters.lang;
  const g: GuideCopy = GUIDE_TEXT[lang] ?? GUIDE_TEXT.es;
  const activeCategories = filters.services;

  const updateFilters = useCallback(
    (updater: (prev: FrontofficeFilterState) => FrontofficeFilterState) => setFilters(updater),
    []
  );

  // Filtros → URL (en un efecto: Next intercepta replaceState y no puede ejecutarse durante el render)
  useEffect(() => {
    const nextUrl = buildFilteredUrl(pathname, filters);
    if (nextUrl !== `${window.location.pathname}${window.location.search}`) {
      window.history.replaceState(window.history.state, '', nextUrl);
    }
  }, [filters, pathname]);

  // Idioma del navegador si la URL no lo fija (útil para quien no habla castellano)
  useEffect(() => {
    // Se mira la URL con la que se abrió la página (el efecto de URL puede haber quitado `lang=es`).
    if (initialUrlHasLang.current) return;
    let saved: string | null = null;
    try {
      saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    } catch {
      /* almacenamiento bloqueado */
    }
    const nav = (navigator.language || '').toLowerCase();
    const detected: Lang | null =
      saved === 'es' || saved === 'ca' || saved === 'en'
        ? saved
        : nav.startsWith('ca')
          ? 'ca'
          : nav.startsWith('en')
            ? 'en'
            : null;
    if (detected) updateFilters((prev) => ({ ...prev, lang: detected }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onPopState = () => setFilters(parseFiltersFromSearchParams(window.location.search));
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const changeLang = useCallback(
    (code: Lang) => {
      try {
        window.localStorage.setItem(LANG_STORAGE_KEY, code);
      } catch {
        /* almacenamiento bloqueado */
      }
      updateFilters((prev) => ({ ...prev, lang: code }));
    },
    [updateFilters]
  );

  // Conexión + Service Worker + cacheo de la propia app
  useEffect(() => {
    setIsOnline(window.navigator.onLine);
    const on = () => setIsOnline(true);
    const off = () => setIsOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);

    if (getOfflineMapStatus().status === 'complete') setOffline({ kind: 'ready' });

    let cancelled = false;
    registerServiceWorker().then((reg) => {
      if (cancelled || !reg) return;
      setSwReady(true);
      const cacheAssets = () => void cacheLoadedAssets();
      if (document.readyState === 'complete') window.setTimeout(cacheAssets, 1500);
      else window.addEventListener('load', () => window.setTimeout(cacheAssets, 1500), { once: true });
      void requestPersistentStorage();
    });
    return () => {
      cancelled = true;
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  // Guardar el mapa de Barcelona por defecto, sin pedirlo. Si quedó a medias, se reanuda.
  useEffect(() => {
    if (!swReady || !isOnline) return;
    if (getOfflineMapStatus().status === 'complete') {
      setOffline({ kind: 'ready' });
      return;
    }
    if (!shouldAutoSaveMap()) return;
    let cancelled = false;
    const start = window.setTimeout(async () => {
      setOffline({ kind: 'saving', pct: 0 });
      try {
        const res = await downloadOfflineMap((done, total) => {
          if (!cancelled) setOffline({ kind: 'saving', pct: Math.round((done / Math.max(total, 1)) * 100) });
        });
        if (!cancelled) setOffline(res.failed > 0 ? { kind: 'partial' } : { kind: 'ready' });
      } catch {
        if (!cancelled) setOffline({ kind: 'partial' });
      }
    }, 2500);
    return () => {
      cancelled = true;
      window.clearTimeout(start);
    };
  }, [swReady, isOnline]);

  useEffect(() => {
    const timer = window.setInterval(() => setNowTick(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  // Local-first: lo guardado en el dispositivo primero, luego la red
  useEffect(() => {
    let active = true;
    (async () => {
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
          if (!cached) setSyncError(true);
          setLoading(false);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [isOnline]);

  /** Temas: multiselección (un lugar aparece si ofrece cualquiera de los temas marcados). */
  const setCategories = useCallback(
    (values: string[]) => {
      const valid = new Set<string>(SERVICE_CATEGORIES);
      updateFilters((prev) => ({
        ...prev,
        services: values.filter((v): v is ServiceCategory => valid.has(v)),
      }));
    },
    [updateFilters]
  );

  const clearAllFilters = useCallback(() => {
    updateFilters(resetFilters);
    setUserLocation(null);
    setGeoState('idle');
  }, [updateFilters]);

  const toggleNearMe = useCallback(() => {
    if (userLocation) {
      setUserLocation(null);
      setGeoState('idle');
      return;
    }
    if (!('geolocation' in navigator)) {
      setGeoState('denied');
      return;
    }
    setGeoState('locating');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setGeoState('idle');
      },
      () => setGeoState('denied'),
      { enableHighAccuracy: false, timeout: 12_000, maximumAge: 120_000 }
    );
  }, [userLocation]);

  const handleCopyLink = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      setCopiedLink(false);
    }
  }, []);

  const filtered = useMemo(
    () => filterPublicCatalog(catalog, filters, nowTick),
    [catalog, filters, nowTick]
  );

  const results = useMemo(() => {
    const rows = filtered.centers.map((center) => {
      const open = isCenterOpenNow(center, nowTick);
      const distance =
        userLocation && typeof center.latitude === 'number' && typeof center.longitude === 'number'
          ? distanceMeters(userLocation, { lat: center.latitude, lng: center.longitude })
          : null;
      return { center, open, distance };
    });
    const rank = (o: boolean | null) => (o === true ? 0 : o === null ? 1 : 2);
    rows.sort((a, b) => {
      if (a.distance !== null && b.distance !== null) return a.distance - b.distance;
      const r = rank(a.open) - rank(b.open);
      return r !== 0 ? r : a.center.name.localeCompare(b.center.name, lang);
    });
    return rows;
  }, [filtered.centers, nowTick, userLocation, lang]);

  const distanceById = useMemo(() => new Map(results.map((r) => [r.center.id, r.distance])), [results]);
  const sortedCenters = useMemo(() => results.map((r) => r.center), [results]);
  const filtersActive = hasActiveFilters(filters) || Boolean(userLocation);
  const activeFilterCount = countActiveFilters(filters) + (userLocation ? 1 : 0);
  const listOpen = filters.view === 'list';
  const listOpenMobile = !isDesktop && listOpen;
  const listOpenDesktop = isDesktop && listOpen;
  const setListOpen = (open: boolean) =>
    updateFilters((prev) => ({ ...prev, view: open ? 'list' : 'map' }));
  const fitPadding = useMemo(
    () =>
      isDesktop
        ? { top: 170, right: 72, bottom: 80, left: listOpenDesktop ? 440 : 40 }
        : { top: 160, right: 24, bottom: 84, left: 24 },
    [isDesktop, listOpenDesktop]
  );

  // ------------------------------------------------------------------ UI pieces

  const searchInput = (className?: string) => (
    <div className={cn('relative', className)}>
      <label htmlFor="guide-search" className="sr-only">
        {g.searchLabel}
      </label>
      <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        id="guide-search"
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        value={filters.q}
        onChange={(e) => updateFilters((prev) => ({ ...prev, q: e.target.value }))}
        placeholder={g.searchPlaceholder}
        className="h-10 bg-background pl-9 pr-9 text-[15px]"
      />
      {filters.q && (
        <button
          type="button"
          onClick={() => updateFilters((prev) => ({ ...prev, q: '' }))}
          aria-label={g.clear}
          className="absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-sm text-muted-foreground hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );

  /** Chip de filtro compacto (pictograma Arrels + texto). Se invierte al activarse. */
  const chipClass =
    'h-9 shrink-0 gap-1.5 rounded-md border border-border bg-background px-2.5 text-[13px] font-semibold text-foreground shadow-sm hover:bg-muted hover:text-foreground data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-white';

  const openNowToggle = (
    <Toggle
      pressed={filters.openNow}
      onPressedChange={(v) => updateFilters((prev) => ({ ...prev, openNow: v }))}
      className={chipClass}
    >
      <span aria-hidden="true" className={cn('h-2 w-2 rounded-full', filters.openNow ? 'bg-white' : 'bg-arrels-success-dark')} />
      {g.openNow}
    </Toggle>
  );

  /** Temas como grupo de selección múltiple (shadcn ToggleGroup). Cada chip activo lleva una ✕. */
  const categoryToggles = (
    <>
      {filters.services.length > 0 && (
        <Button
          variant="outline"
          size="sm"
          onClick={() => updateFilters((prev) => clearFilter(prev, 'services'))}
          className="h-9 shrink-0 gap-1 border-primary bg-background px-2.5 text-[13px] font-semibold text-primary shadow-sm hover:bg-secondary hover:text-primary"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
          {g.clearTopics}
          <span className="tabular-nums">({filters.services.length})</span>
        </Button>
      )}
      <ToggleGroup
        type="multiple"
        value={filters.services}
        onValueChange={setCategories}
        aria-label={g.topicsLabel}
        className={cn('justify-start gap-1.5', isDesktop ? 'min-w-0 flex-1 flex-wrap' : 'shrink-0 flex-nowrap')}
      >
        {SERVICE_CATEGORIES.map((cat) => {
          const on = filters.services.includes(cat);
          return (
            <ToggleGroupItem key={cat} value={cat} className={chipClass}>
              <GuideIcon kind={cat} size={20} tone={on ? 'white' : 'brand'} />
              <span>{CATEGORY_LABELS[lang][cat]}</span>
              {on && <X className="h-3.5 w-3.5 opacity-80" aria-hidden="true" />}
            </ToggleGroupItem>
          );
        })}
      </ToggleGroup>
    </>
  );

  /** Quitar todos los filtros: al final en escritorio, al principio en móvil (fila con scroll horizontal). */
  const clearAllChip = filtersActive ? (
    <Button
      variant="ghost"
      size="sm"
      onClick={clearAllFilters}
      className="h-9 shrink-0 gap-1 bg-background/90 px-2.5 text-[13px] font-semibold text-primary shadow-sm hover:bg-secondary hover:text-primary"
    >
      <X className="h-3.5 w-3.5" aria-hidden="true" />
      {g.clearAll(activeFilterCount)}
    </Button>
  ) : null;

  const quickToggles = (
    <>
      {!isDesktop && clearAllChip}
      {openNowToggle}
      <Toggle
        pressed={filters.women}
        onPressedChange={(v) => updateFilters((prev) => ({ ...prev, women: v }))}
        className={chipClass}
      >
        <GuideIcon kind="women" size={20} tone={filters.women ? 'white' : 'brand'} />
        {g.women}
      </Toggle>
      <Toggle
        pressed={filters.pets}
        onPressedChange={(v) => updateFilters((prev) => ({ ...prev, pets: v }))}
        className={chipClass}
      >
        <GuideIcon kind="pets" size={20} tone={filters.pets ? 'white' : 'brand'} />
        {g.pets}
      </Toggle>
      {isDesktop && clearAllChip}
    </>
  );

  const toggleDistrict = (id: BarcelonaDistrictId) =>
    updateFilters((prev) => toggleFilterValue(prev, 'districts', id));

  const districtLabel =
    filters.districts.length === 0
      ? g.anyDistrict
      : filters.districts.length === 1
        ? getDistrictName(filters.districts[0])
        : g.districtsCount(filters.districts.length);

  /** Selector de distritos con búsqueda y selección múltiple (shadcn Command). */
  const districtPicker = (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          className={cn(
            'h-10 max-w-[42%] shrink-0 gap-1.5 bg-background px-3 shadow-md lg:max-w-none',
            filters.districts.length > 0 && 'border-primary text-primary'
          )}
          aria-label={`${g.districtLabel}: ${districtLabel}`}
        >
          <MapPin className="h-4 w-4 shrink-0" />
          <span className="truncate">
            {filters.districts.length === 0 && !isDesktop ? g.districtLabel : districtLabel}
          </span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-60" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 p-0">
        <Command>
          <CommandInput placeholder={g.districtSearch} />
          <CommandList className="max-h-[50vh]">
            <CommandEmpty>{g.noDistrict}</CommandEmpty>
            <CommandGroup>
              <CommandItem
                value={g.anyDistrict}
                onSelect={() => updateFilters((prev) => clearFilter(prev, 'districts'))}
                className="h-10"
              >
                <Check className={cn('h-4 w-4', filters.districts.length === 0 ? 'opacity-100' : 'opacity-0')} />
                {g.anyDistrict}
              </CommandItem>
              {BARCELONA_DISTRICTS.map((d) => {
                const on = filters.districts.includes(d.id);
                return (
                  <CommandItem key={d.id} value={d.name} onSelect={() => toggleDistrict(d.id)} className="h-10">
                    <Check className={cn('h-4 w-4', on ? 'opacity-100' : 'opacity-0')} />
                    {d.name}
                  </CommandItem>
                );
              })}
            </CommandGroup>
          </CommandList>
        </Command>
        {filters.districts.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-border p-2">
            {filters.districts.map((id) => (
              <Button
                key={id}
                variant="secondary"
                size="sm"
                onClick={() => toggleDistrict(id)}
                aria-label={`${g.clearDistricts}: ${getDistrictName(id)}`}
                className="h-7 gap-1 px-2 text-xs font-semibold"
              >
                {getDistrictName(id)}
                <X className="h-3 w-3" aria-hidden="true" />
              </Button>
            ))}
            <Button
              variant="link"
              size="sm"
              className="ml-auto h-7 px-1 text-[13px]"
              onClick={() => updateFilters((prev) => clearFilter(prev, 'districts'))}
            >
              {g.clearDistricts}
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );

  const socialServicesList = (
    <div className="divide-y divide-border">
      <a href="tel:900703030" className="flex items-center gap-3 px-4 py-3 hover:bg-muted">
        <Phone className="h-4 w-4 text-primary" aria-hidden="true" />
        <span className="flex-1 text-sm font-semibold">{g.urgentPhone}</span>
        <span className="tabular-nums text-sm font-semibold text-primary">900 703 030</span>
      </a>
      {filtered.socialServices.map((center) => (
        <button
          key={center.id}
          type="button"
          onClick={() => {
            setSocialOpen(false);
            setActiveCenter(center);
          }}
          className="block w-full px-4 py-2.5 text-left hover:bg-muted"
        >
          <span className="block text-sm font-semibold leading-snug">{center.name}</span>
          <span className="block text-xs text-muted-foreground">{center.address}</span>
        </button>
      ))}
    </div>
  );

  const offlineStatus =
    offline.kind === 'unknown' ? null : (
      <p className="flex items-center gap-2 text-xs text-muted-foreground" aria-live="polite">
        {offline.kind === 'saving' ? (
          <>
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            {g.offlineSaving(offline.pct)}
          </>
        ) : offline.kind === 'ready' ? (
          <>
            <CloudCheck className="h-3.5 w-3.5 text-arrels-success-dark" aria-hidden="true" />
            {g.offlineReady}
          </>
        ) : (
          <>
            <CloudDownload className="h-3.5 w-3.5" aria-hidden="true" />
            {g.offlinePartial}
          </>
        )}
      </p>
    );

  const resultsBody = (
    <>
      {loading && !catalog && <p className="px-4 py-10 text-center text-sm text-muted-foreground">{g.loading}</p>}
      {syncError && !catalog && (
        <p role="alert" className="m-4 rounded-md bg-muted p-4 text-sm font-semibold">
          {g.noData}
        </p>
      )}
      {catalog && results.length === 0 && (
        <div className="px-4 py-10 text-center">
          <p className="font-semibold">{g.noResults}</p>
          <p className="text-sm text-muted-foreground">{g.noResultsHint}</p>
          {filtersActive && (
            <Button variant="outline" size="sm" className="mt-3" onClick={clearAllFilters}>
              {g.clear}
            </Button>
          )}
        </div>
      )}
      {catalog && results.length > 0 && (
        <ul className="divide-y divide-border">
          {results.map(({ center, open, distance }) => (
            <li key={center.id}>
              <ResultRow
                center={center}
                open={open}
                distance={distance}
                active={activeCenter?.id === center.id}
                activeCategories={activeCategories}
                lang={lang}
                g={g}
                now={nowTick}
                onSelect={setActiveCenter}
              />
            </li>
          ))}
        </ul>
      )}
    </>
  );

  const resultsSummary = (
    <div className="flex items-center justify-between gap-2 text-[13px]">
      <p aria-live="polite">
        <span className="font-semibold">{catalog ? g.places(results.length) : ''}</span>
        {catalog && results.length > 1 && (
          <span className="text-muted-foreground"> · {userLocation ? g.sortedByDistance : g.sortedOpenFirst}</span>
        )}
      </p>
      {filtersActive && (
        <Button variant="link" size="sm" className="h-auto px-0 text-[13px]" onClick={clearAllFilters}>
          {g.clear}
        </Button>
      )}
    </div>
  );

  const footerMeta = (
    <div className="space-y-2 px-4 py-3">
      {offlineStatus}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <span>
          {g.savedOn}: {formatDate(syncedAt, lang)}
        </span>
        <button type="button" onClick={handleCopyLink} className="inline-flex items-center gap-1 underline-offset-2 hover:underline">
          <Link2 className="h-3 w-3" aria-hidden="true" />
          {copiedLink ? g.linkCopied : g.shareLink}
        </button>
        {!embedded && (
          <Link href="/backoffice" className="underline-offset-2 hover:underline">
            {g.staffArea}
          </Link>
        )}
      </div>
    </div>
  );

  const map = catalog ? (
    <GuideMap
      centers={sortedCenters}
      socialServices={filtered.socialServices}
      activeCenterId={activeCenter?.id ?? null}
      activeCategories={activeCategories}
      userLocation={userLocation}
      lang={lang}
      onSelectCenter={setActiveCenter}
      className="h-full w-full"
      showZoomControl={isDesktop}
      fitPadding={fitPadding}
    />
  ) : (
    <div className="flex h-full items-center justify-center bg-muted text-sm text-muted-foreground">
      {syncError ? g.noData : g.loading}
    </div>
  );

  // ------------------------------------------------------------------ Layout
  // Mismo patrón en móvil y escritorio: el mapa ocupa todo y los controles flotan encima.
  // La lista se abre bajo demanda (cajón inferior en móvil, panel lateral en escritorio).

  const socialButton = (
    <Button
      variant="outline"
      className={cn('h-11 justify-start gap-2 bg-background px-3 shadow-md', !isDesktop && 'flex-1')}
      onClick={isDesktop ? undefined : () => setSocialOpen(true)}
    >
      <ShieldCheck className="h-4 w-4 text-primary" />
      <span className="truncate">{g.urgentShort}</span>
    </Button>
  );

  const listButton = (
    <Button
      className={cn('h-11 gap-2 px-4 shadow-md', !isDesktop && 'flex-1')}
      onClick={() => setListOpen(!listOpen)}
      aria-expanded={listOpen}
    >
      <List className="h-4 w-4" />
      {g.seeList}
      {catalog && <span className="tabular-nums opacity-80">· {results.length}</span>}
    </Button>
  );

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-background text-foreground">
      <header className="z-[1001] flex h-12 shrink-0 items-center gap-2 border-b border-border bg-background px-3">
        <ArrelsLogo compact />
        <div className="ml-auto flex items-center gap-1.5">
          {!isOnline && (
            <span
              role="status"
              data-testid="connection-status-bar"
              title={g.offlineUsingSaved}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-muted px-2.5 text-xs font-semibold"
            >
              <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{g.offlineNow}</span>
            </span>
          )}
          <Button
            variant="outline"
            size="sm"
            className="h-9 px-2.5"
            onClick={() => setPdfModalOpen(true)}
            aria-label={g.printGuide}
          >
            <Printer className="h-4 w-4" />
            <span className="hidden sm:inline">{g.printGuide}</span>
          </Button>
          <LanguageSwitcher lang={lang} onChange={changeLang} />
        </div>
      </header>

      {!isOnline && (
        <p className="shrink-0 border-b border-border bg-muted px-3 py-1 text-xs text-arrels-dark">
          {g.offlineUsingSaved} · {g.savedOn.toLowerCase()} {formatDate(syncedAt, lang)}
        </p>
      )}

      <section className="relative min-h-0 flex-1" aria-label={g.map}>
        <div className="absolute inset-0">{map}</div>

        {/* Escritorio: panel de lista bajo demanda */}
        {listOpenDesktop && (
          <aside
            className="absolute inset-y-0 left-0 z-[1000] flex w-[420px] flex-col border-r border-border bg-background shadow-xl"
            aria-label={g.list}
          >
            <div className="flex items-center gap-2 border-b border-border px-4 py-2.5">
              <div className="flex-1">{resultsSummary}</div>
              <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setListOpen(false)} aria-label={g.map}>
                <X className="h-4 w-4" />
              </Button>
            </div>
            <div className="arrels-thin-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain">
              {resultsBody}
              <Separator />
              {footerMeta}
            </div>
          </aside>
        )}

        {/* Controles flotantes: 1) buscar + distritos  2) abierto, mujeres, animales  3) categorías */}
        <div
          className={cn(
            'pointer-events-none absolute top-0 z-[1000] space-y-2 p-2 lg:p-3',
            isDesktop ? (listOpenDesktop ? 'left-[420px] right-16' : 'left-0 right-16') : 'inset-x-0'
          )}
        >
          <div className={cn('pointer-events-auto flex gap-2', isDesktop && 'max-w-[620px]')}>
            {searchInput('flex-1 rounded-md shadow-md')}
            {districtPicker}
          </div>
          <div
            role="group"
            aria-label={g.quickFiltersLabel}
            className={cn(
              'pointer-events-auto flex gap-1.5',
              isDesktop ? 'flex-wrap' : '-mx-2 overflow-x-auto px-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
            )}
          >
            {quickToggles}
          </div>
          <div
            className={cn(
              'pointer-events-auto flex gap-1.5 pb-1',
              isDesktop ? 'flex-wrap' : '-mx-2 overflow-x-auto px-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
            )}
          >
            {categoryToggles}
          </div>
        </div>

        {/* Botón "Cerca de mí" */}
        <div className={cn('absolute right-3 z-[1000] flex flex-col items-end gap-2', isDesktop ? 'bottom-[104px]' : 'bottom-20')}>
          {geoState === 'denied' && (
            <p role="alert" className="max-w-[220px] rounded-md bg-background px-3 py-2 text-xs shadow-md">
              {g.locationDenied}
            </p>
          )}
          <Button
            variant={userLocation ? 'default' : 'outline'}
            size="icon"
            className={cn('h-11 w-11 shadow-md', !userLocation && 'bg-background')}
            onClick={toggleNearMe}
            aria-pressed={Boolean(userLocation)}
            aria-label={g.nearMe}
            title={g.nearMe}
          >
            {geoState === 'locating' ? <Loader2 className="h-5 w-5 animate-spin" /> : <LocateFixed className="h-5 w-5" />}
          </Button>
        </div>

        {/* Barra inferior: servicios sociales (siempre visibles) + abrir lista */}
        <div
          data-testid="social-services-block"
          className={cn(
            'absolute bottom-4 z-[1000] flex gap-2',
            isDesktop ? (listOpenDesktop ? 'left-[436px]' : 'left-4') : 'inset-x-3'
          )}
        >
          {isDesktop ? (
            <Popover open={socialOpen} onOpenChange={setSocialOpen}>
              <PopoverTrigger asChild>{socialButton}</PopoverTrigger>
              <PopoverContent side="top" align="start" className="w-96 p-0">
                <div className="border-b border-border px-4 py-3">
                  <p className="text-sm font-semibold">{g.urgentTitle}</p>
                  <p className="text-xs text-muted-foreground">{g.urgentSubtitle}</p>
                </div>
                <div className="max-h-[50vh] overflow-y-auto">{socialServicesList}</div>
              </PopoverContent>
            </Popover>
          ) : (
            socialButton
          )}
          {listButton}
        </div>
      </section>

      {/* ---------- Cajones móviles ---------- */}
      {!isDesktop && (
        <>
          <Drawer open={listOpenMobile} onOpenChange={setListOpen}>
            <DrawerContent className="h-[85dvh]">
              <DrawerHeader className="pb-2 text-left">
                <DrawerTitle className="sr-only">{g.list}</DrawerTitle>
                <DrawerDescription className="sr-only">{g.places(results.length)}</DrawerDescription>
                {resultsSummary}
              </DrawerHeader>
              <Separator />
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                {resultsBody}
                <Separator />
                {footerMeta}
              </div>
            </DrawerContent>
          </Drawer>

          <Drawer open={socialOpen} onOpenChange={setSocialOpen}>
            <DrawerContent>
              <DrawerHeader className="text-left">
                <DrawerTitle>{g.urgentTitle}</DrawerTitle>
                <DrawerDescription>{g.urgentSubtitle}</DrawerDescription>
              </DrawerHeader>
              <div className="max-h-[60dvh] overflow-y-auto pb-6">{socialServicesList}</div>
            </DrawerContent>
          </Drawer>
        </>
      )}

      <CenterDetailDrawer
        center={activeCenter}
        lang={lang}
        onClose={() => setActiveCenter(null)}
        distanceMeters={activeCenter ? distanceById.get(activeCenter.id) ?? null : null}
      />

      <PdfDownloadModal
        isOpen={pdfModalOpen}
        isOnline={isOnline}
        filterState={filters}
        allCenters={catalog?.centers ?? []}
        filteredCount={filtered.centers.length}
        onClose={() => setPdfModalOpen(false)}
      />
    </div>
  );
}
