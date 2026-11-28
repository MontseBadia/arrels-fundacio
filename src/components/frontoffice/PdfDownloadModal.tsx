'use client';

import React, { useEffect, useMemo, useState } from 'react';
import * as RadioGroupPrimitive from '@radix-ui/react-radio-group';
import { AlertTriangle, Download, Loader2, Printer, Search, ShieldCheck, WifiOff, X } from 'lucide-react';
import type { Lang, PublicCenter } from '@/backend/catalog/domain/types';
import { getDistrictName } from '@/backend/shared/domain/value-objects/District';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  buildPdfApiUrl,
  hasActiveFilters,
  type FrontofficeFilterState,
} from '@/lib/frontoffice/url-filters';
import { cn } from '@/lib/utils';

interface PdfDownloadModalProps {
  isOpen: boolean;
  isOnline: boolean;
  filterState: FrontofficeFilterState;
  allCenters: PublicCenter[];
  filteredCount: number;
  onToggleSelectForPdf: (centerId: string) => void;
  onClose: () => void;
}

type ModalPdfMode = 'full' | 'filtered' | 'selected';

interface ModalCopy {
  title: string;
  description: string;
  whatLabel: string;
  full: string;
  fullHint: string;
  filtered: string;
  filteredHint: string;
  filteredDisabledHint: string;
  selected: string;
  selectedHint: string;
  places: (n: number) => string;
  searchPlaceholder: string;
  searchLabel: string;
  noMatches: string;
  clearSelection: string;
  selectedCount: (n: number) => string;
  pickAtLeastOne: string;
  socialNote: string;
  offlineTitle: string;
  offlineBody: string;
  cancel: string;
  download: string;
  generating: string;
  error: string;
}

const COPY: Record<Lang, ModalCopy> = {
  es: {
    title: 'Imprimir guía',
    description:
      'Crea un PDF para imprimir y repartir, con mapa numerado y código QR a la guía digital.',
    whatLabel: '¿Qué quieres imprimir?',
    full: 'Toda la guía',
    fullHint: 'Todos los lugares de acceso directo',
    filtered: 'Lo que estoy viendo',
    filteredHint: 'Solo los lugares que muestran tus filtros',
    filteredDisabledHint: 'Usa los filtros del mapa para activar esta opción',
    selected: 'Elegir lugares',
    selectedHint: 'Marca uno a uno los lugares que quieres',
    places: (n) => (n === 1 ? '1 lugar' : `${n} lugares`),
    searchPlaceholder: 'Buscar por nombre, calle o distrito',
    searchLabel: 'Buscar lugares',
    noMatches: 'Ningún lugar coincide con la búsqueda.',
    clearSelection: 'Quitar todos',
    selectedCount: (n) => (n === 1 ? '1 elegido' : `${n} elegidos`),
    pickAtLeastOne: 'Elige al menos un lugar para descargar.',
    socialNote: 'Los servicios sociales (SIS, SAIER y CUESB) se incluyen siempre.',
    offlineTitle: 'Sin conexión',
    offlineBody:
      'Para crear el PDF necesitas internet. Mientras tanto puedes seguir usando la guía sin conexión.',
    cancel: 'Cancelar',
    download: 'Descargar PDF',
    generating: 'Creando PDF…',
    error: 'No se pudo crear el PDF. Comprueba la conexión e inténtalo de nuevo.',
  },
  ca: {
    title: 'Imprimir la guia',
    description:
      'Crea un PDF per imprimir i repartir, amb mapa numerat i codi QR a la guia digital.',
    whatLabel: 'Què vols imprimir?',
    full: 'Tota la guia',
    fullHint: "Tots els llocs d'accés directe",
    filtered: 'El que estic veient',
    filteredHint: 'Només els llocs que mostren els teus filtres',
    filteredDisabledHint: 'Fes servir els filtres del mapa per activar aquesta opció',
    selected: 'Triar llocs',
    selectedHint: 'Marca un a un els llocs que vols',
    places: (n) => (n === 1 ? '1 lloc' : `${n} llocs`),
    searchPlaceholder: 'Cerca per nom, carrer o districte',
    searchLabel: 'Cercar llocs',
    noMatches: 'Cap lloc coincideix amb la cerca.',
    clearSelection: 'Treure tots',
    selectedCount: (n) => (n === 1 ? '1 triat' : `${n} triats`),
    pickAtLeastOne: 'Tria almenys un lloc per descarregar.',
    socialNote: 'Els serveis socials (SIS, SAIER i CUESB) sempre hi són inclosos.',
    offlineTitle: 'Sense connexió',
    offlineBody:
      'Per crear el PDF necessites internet. Mentrestant pots continuar fent servir la guia sense connexió.',
    cancel: 'Cancel·lar',
    download: 'Descarregar PDF',
    generating: 'Creant PDF…',
    error: "No s'ha pogut crear el PDF. Comprova la connexió i torna-ho a provar.",
  },
  en: {
    title: 'Print the guide',
    description:
      'Create a PDF to print and hand out, with a numbered map and a QR code to the digital guide.',
    whatLabel: 'What do you want to print?',
    full: 'The whole guide',
    fullHint: 'Every direct-access place',
    filtered: 'What I am viewing',
    filteredHint: 'Only the places your filters show',
    filteredDisabledHint: 'Use the map filters to enable this option',
    selected: 'Choose places',
    selectedHint: 'Tick the places you want one by one',
    places: (n) => (n === 1 ? '1 place' : `${n} places`),
    searchPlaceholder: 'Search by name, street or district',
    searchLabel: 'Search places',
    noMatches: 'No place matches your search.',
    clearSelection: 'Clear all',
    selectedCount: (n) => `${n} chosen`,
    pickAtLeastOne: 'Choose at least one place to download.',
    socialNote: 'Social services (SIS, SAIER and CUESB) are always included.',
    offlineTitle: 'You are offline',
    offlineBody: 'You need internet to create the PDF. Meanwhile you can keep using the guide offline.',
    cancel: 'Cancel',
    download: 'Download PDF',
    generating: 'Creating PDF…',
    error: 'The PDF could not be created. Check your connection and try again.',
  },
};

function normalize(value: string): string {
  return value.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
}

function initialMode(filterState: FrontofficeFilterState, filtersActive: boolean): ModalPdfMode {
  if (filterState.selected.length > 0) return 'selected';
  if (filtersActive) return 'filtered';
  return 'full';
}

interface ModeOptionProps {
  value: ModalPdfMode;
  title: string;
  hint: string;
  count: string;
  disabled?: boolean;
  checked: boolean;
}

function ModeOption({ value, title, hint, count, disabled, checked }: ModeOptionProps) {
  return (
    <RadioGroupPrimitive.Item
      value={value}
      disabled={disabled}
      className={cn(
        'group flex min-h-[56px] w-full items-center gap-3 rounded-md border px-3.5 py-2.5 text-left transition-colors',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1',
        'disabled:cursor-not-allowed disabled:opacity-55',
        checked ? 'border-foreground bg-muted' : 'border-border bg-background hover:bg-muted/60',
      )}
    >
      <span
        aria-hidden
        className={cn(
          'flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border-2',
          checked ? 'border-foreground' : 'border-muted-foreground/60',
        )}
      >
        <RadioGroupPrimitive.Indicator className="h-2 w-2 rounded-full bg-foreground" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold text-foreground">{title}</span>
        <span className="block text-xs leading-snug text-muted-foreground">{hint}</span>
      </span>
      <span className="shrink-0 text-xs font-semibold tabular-nums text-foreground">{count}</span>
    </RadioGroupPrimitive.Item>
  );
}

export function PdfDownloadModal({
  isOpen,
  isOnline,
  filterState,
  allCenters,
  filteredCount,
  onToggleSelectForPdf,
  onClose,
}: PdfDownloadModalProps) {
  const lang: Lang = filterState.lang;
  const t = COPY[lang] ?? COPY.es;
  const filtersActive = hasActiveFilters(filterState);

  const [mode, setMode] = useState<ModalPdfMode>(initialMode(filterState, filtersActive));
  const [query, setQuery] = useState('');
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setDownloadError(null);
    setQuery('');
    setMode(initialMode(filterState, filtersActive));
    // Solo al abrir: no cambiar el modo mientras el usuario marca lugares
  }, [isOpen]);

  const pickable = useMemo(
    () =>
      allCenters
        .filter((c) => c.socialServicesBlock === 'none')
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name, lang)),
    [allCenters, lang],
  );
  const totalCount = pickable.length;

  const selectedSet = useMemo(() => new Set(filterState.selected), [filterState.selected]);
  const selectedCount = pickable.filter((c) => selectedSet.has(c.id)).length;

  const visible = useMemo(() => {
    const q = normalize(query);
    if (!q) return pickable;
    return pickable.filter((c) =>
      normalize(`${c.name} ${c.address} ${getDistrictName(c.district)}`).includes(q),
    );
  }, [pickable, query]);

  const effectiveMode: ModalPdfMode = mode === 'filtered' && !filtersActive ? 'full' : mode;
  const blockedBySelection = effectiveMode === 'selected' && selectedCount === 0;
  const canDownload = isOnline && !downloading && !blockedBySelection;

  async function handleDownload() {
    if (!canDownload) return;
    setDownloading(true);
    setDownloadError(null);
    try {
      const res = await fetch(buildPdfApiUrl(effectiveMode, filterState));
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = 'guia-arrels-barcelona.pdf';
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objectUrl);
      onClose();
    } catch {
      setDownloadError(t.error);
    } finally {
      setDownloading(false);
    }
  }

  function clearSelection() {
    for (const id of filterState.selected) onToggleSelectForPdf(id);
  }

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        className={cn(
          'max-h-[92dvh] grid-rows-[auto_minmax(0,1fr)_auto] gap-0 rounded-md p-0 sm:max-w-[480px]',
          // Móvil: hoja anclada abajo, a todo el ancho
          'max-sm:bottom-0 max-sm:top-auto max-sm:w-full max-sm:max-w-none max-sm:translate-y-0 max-sm:rounded-b-none max-sm:border-x-0 max-sm:border-b-0',
        )}
      >
        <DialogHeader className="border-b border-border bg-background px-5 pb-4 pt-5">
          <DialogTitle className="flex items-center gap-2 font-sans text-lg font-bold">
            <Printer className="h-5 w-5 shrink-0 text-foreground" aria-hidden />
            {t.title}
          </DialogTitle>
          <DialogDescription className="text-sm leading-snug text-muted-foreground">
            {t.description}
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 space-y-4 overflow-y-auto px-5 py-4">
          {!isOnline && (
            <div
              role="alert"
              data-testid="pdf-offline-warning"
              className="flex items-start gap-3 rounded-md border border-foreground/25 bg-muted p-3"
            >
              <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-foreground" aria-hidden />
              <div className="text-sm">
                <p className="font-bold text-foreground">{t.offlineTitle}</p>
                <p className="text-muted-foreground">{t.offlineBody}</p>
              </div>
            </div>
          )}

          <fieldset className="space-y-2" disabled={!isOnline}>
            <legend className="mb-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">
              {t.whatLabel}
            </legend>
            <RadioGroupPrimitive.Root
              value={effectiveMode}
              onValueChange={(value) => setMode(value as ModalPdfMode)}
              aria-label={t.whatLabel}
              className="grid gap-2"
              disabled={!isOnline}
            >
              <ModeOption
                value="full"
                title={t.full}
                hint={t.fullHint}
                count={t.places(totalCount)}
                checked={effectiveMode === 'full'}
              />
              <ModeOption
                value="filtered"
                title={t.filtered}
                hint={filtersActive ? t.filteredHint : t.filteredDisabledHint}
                count={filtersActive ? t.places(filteredCount) : '—'}
                disabled={!filtersActive}
                checked={effectiveMode === 'filtered'}
              />
              <ModeOption
                value="selected"
                title={t.selected}
                hint={t.selectedHint}
                count={`(${selectedCount})`}
                checked={effectiveMode === 'selected'}
              />
            </RadioGroupPrimitive.Root>
          </fieldset>

          {effectiveMode === 'selected' && (
            <div className="rounded-md border border-border">
              <div className="flex items-center gap-2 border-b border-border p-2">
                <div className="relative flex-1">
                  <Search
                    className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                    aria-hidden
                  />
                  <Input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={t.searchPlaceholder}
                    aria-label={t.searchLabel}
                    className="h-11 pl-8 text-base sm:h-10 sm:text-sm"
                  />
                </div>
                {selectedCount > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={clearSelection}
                    className="h-11 shrink-0 px-2.5 text-xs font-semibold sm:h-10"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden />
                    {t.clearSelection}
                  </Button>
                )}
              </div>
              <ScrollArea className="h-56">
                {visible.length === 0 ? (
                  <p className="px-3 py-6 text-center text-sm text-muted-foreground">{t.noMatches}</p>
                ) : (
                  <ul className="divide-y divide-border">
                    {visible.map((c) => {
                      const checked = selectedSet.has(c.id);
                      const inputId = `pdf-pick-${c.id}`;
                      return (
                        <li key={c.id}>
                          <label
                            htmlFor={inputId}
                            className={cn(
                              'flex min-h-[44px] cursor-pointer items-center gap-3 px-3 py-2 transition-colors hover:bg-muted/70',
                              checked && 'bg-muted',
                            )}
                          >
                            <Checkbox
                              id={inputId}
                              checked={checked}
                              onCheckedChange={() => onToggleSelectForPdf(c.id)}
                              className="h-[18px] w-[18px] rounded-sm border-foreground/70 data-[state=checked]:border-foreground data-[state=checked]:bg-foreground data-[state=checked]:text-background"
                            />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-semibold text-foreground">
                                {c.name}
                              </span>
                              <span className="block truncate text-xs text-muted-foreground">
                                {c.address} · {getDistrictName(c.district)}
                              </span>
                            </span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </ScrollArea>
              <div className="flex items-center justify-between border-t border-border bg-muted/50 px-3 py-2 text-xs">
                <span className="font-semibold tabular-nums text-foreground">
                  {t.selectedCount(selectedCount)}
                </span>
                {blockedBySelection && <span className="text-muted-foreground">{t.pickAtLeastOne}</span>}
              </div>
            </div>
          )}

          <p className="flex items-start gap-2 text-xs leading-snug text-muted-foreground">
            <ShieldCheck className="mt-px h-4 w-4 shrink-0 text-foreground" aria-hidden />
            <span>{t.socialNote}</span>
          </p>

          {downloadError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-foreground"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden />
              <span>{downloadError}</span>
            </div>
          )}
        </div>

        <DialogFooter className="gap-2 border-t border-border bg-background px-5 py-3 max-sm:pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <Button type="button" variant="outline" onClick={onClose} className="h-11 text-sm sm:h-10">
            {t.cancel}
          </Button>
          <Button
            type="button"
            disabled={!canDownload}
            onClick={handleDownload}
            aria-busy={downloading}
            className="h-11 text-sm sm:h-10"
          >
            {downloading ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            ) : (
              <Download className="h-4 w-4" aria-hidden />
            )}
            {downloading ? t.generating : t.download}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
