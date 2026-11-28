'use client';

import React, { useEffect, useState } from 'react';
import type { PublicCenter } from '@/backend/catalog/domain/types';
import { getDistrictName } from '@/backend/shared/domain/value-objects/District';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import {
  buildPdfApiUrl,
  hasActiveFilters,
  type FrontofficeFilterState,
} from '@/lib/frontoffice/url-filters';
import { UI_TEXT } from '@/lib/i18n/translations';
import { AlertTriangleIcon, PrinterIcon } from './CategoryIcons';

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

export function PdfDownloadModal({
  isOpen,
  isOnline,
  filterState,
  allCenters,
  filteredCount,
  onToggleSelectForPdf,
  onClose,
}: PdfDownloadModalProps) {
  const lang = filterState.lang;
  const t = UI_TEXT[lang];
  const filtersActive = hasActiveFilters(filterState);

  const [mode, setMode] = useState<ModalPdfMode>(
    filterState.selected.length > 0
      ? 'selected'
      : filtersActive
        ? 'filtered'
        : 'full'
  );
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setDownloadError(null);
    if (filterState.selected.length > 0) {
      setMode('selected');
    } else if (filtersActive) {
      setMode('filtered');
    } else {
      setMode('full');
    }
  }, [isOpen, filterState.selected.length, filtersActive]);

  const selectedSet = new Set(filterState.selected);
  const extraCopy =
    lang === 'ca'
      ? {
          bwNotice:
            'Format optimitzat per a impressió en blanc i negre, amb mapa numerat, QR estàtic i el bloc de Serveis Socials (SIS / SAIER / CUESB) sempre inclòs.',
          filteredCountLabel: `${filteredCount} recursos coincidents amb els filtres actuals`,
          selectedCountLabel: `${filterState.selected.length} recursos marcats manualment`,
          pickHint: 'Marca o desmarca recursos concrets per incloure’ls al PDF:',
          generating: 'Generant PDF...',
          networkError:
            'No s’ha pogut descarregar el PDF. Comprova la connexió a internet.',
        }
      : {
          bwNotice:
            'Formato optimizado para impresión en blanco y negro, con mapa numerado, QR estático y el bloque de Servicios Sociales (SIS / SAIER / CUESB) siempre incluido.',
          filteredCountLabel: `${filteredCount} recursos coinciden con los filtros actuales`,
          selectedCountLabel: `${filterState.selected.length} recursos marcados manualmente`,
          pickHint: 'Marca o desmarca recursos concretos para incluirlos en el PDF:',
          generating: 'Generando PDF...',
          networkError:
            'No se pudo descargar el PDF. Comprueba la conexión a internet.',
        };

  async function handleDownload() {
    if (!isOnline) return;
    setDownloading(true);
    setDownloadError(null);

    try {
      const url = buildPdfApiUrl(mode, filterState);
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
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
      setDownloadError(extraCopy.networkError);
    } finally {
      setDownloading(false);
    }
  }

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <PrinterIcon className="h-4 w-4 text-primary shrink-0" />
            <span>{t.pdfModalTitle}</span>
          </DialogTitle>
        </DialogHeader>

        <div className="p-5 space-y-4">
          <p className="text-xs text-arrels-dark leading-relaxed bg-muted border border-arrels-line rounded-lg p-3">
            {extraCopy.bwNotice}
          </p>

          {!isOnline && (
            <div
              role="alert"
              data-testid="pdf-offline-warning"
              className="rounded-xl border-2 border-arrels-warning bg-amber-50 p-3.5 text-sm font-bold text-arrels-ink flex items-start gap-2.5"
            >
              <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0 text-arrels-warning" />
              <span>{t.pdfOfflineWarning}</span>
            </div>
          )}

          {downloadError && (
            <div
              role="alert"
              className="rounded-xl border border-primary bg-secondary p-3 text-xs font-bold text-primary flex items-start gap-2"
            >
              <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{downloadError}</span>
            </div>
          )}

          <RadioGroup
            value={mode}
            onValueChange={(value) => setMode(value as ModalPdfMode)}
            aria-label={t.pdfModalTitle}
          >
            <Label
              htmlFor="pdf-mode-full"
              className={`flex items-start gap-3 rounded-xl border p-3 cursor-pointer transition-colors font-normal ${
                mode === 'full'
                  ? 'border-primary bg-secondary'
                  : 'border-border bg-background hover:bg-muted'
              }`}
            >
              <RadioGroupItem id="pdf-mode-full" value="full" className="mt-0.5" />
              <div>
                <p className="text-sm font-bold text-arrels-ink">{t.pdfModeFull}</p>
              </div>
            </Label>

            <Label
              htmlFor="pdf-mode-filtered"
              className={`flex items-start gap-3 rounded-xl border p-3 cursor-pointer transition-colors font-normal ${
                mode === 'filtered'
                  ? 'border-primary bg-secondary'
                  : 'border-border bg-background hover:bg-muted'
              }`}
            >
              <RadioGroupItem id="pdf-mode-filtered" value="filtered" className="mt-0.5" />
              <div>
                <p className="text-sm font-bold text-arrels-ink">{t.pdfModeFiltered}</p>
                <p className="text-xs text-arrels-dark mt-0.5">{extraCopy.filteredCountLabel}</p>
              </div>
            </Label>

            <Label
              htmlFor="pdf-mode-selected"
              className={`flex items-start gap-3 rounded-xl border p-3 cursor-pointer transition-colors font-normal ${
                mode === 'selected'
                  ? 'border-primary bg-secondary'
                  : 'border-border bg-background hover:bg-muted'
              }`}
            >
              <RadioGroupItem id="pdf-mode-selected" value="selected" className="mt-0.5" />
              <div>
                <p className="text-sm font-bold text-arrels-ink">{t.pdfModeSelected}</p>
                <p className="text-xs text-arrels-dark mt-0.5">{extraCopy.selectedCountLabel}</p>
              </div>
            </Label>
          </RadioGroup>

          {mode === 'selected' && (
            <div className="rounded-xl border border-border bg-muted p-3 space-y-2">
              <p className="text-xs font-bold text-arrels-ink">{extraCopy.pickHint}</p>
              <div className="max-h-40 overflow-y-auto space-y-1 pr-1 arrels-thin-scroll">
                {allCenters
                  .filter((c) => c.socialServicesBlock === 'none')
                  .map((c) => {
                    const checked = selectedSet.has(c.id);
                    return (
                      <Label
                        key={c.id}
                        className="flex items-center gap-2 rounded px-2 py-1 text-xs font-normal hover:bg-background cursor-pointer"
                      >
                        <Checkbox
                          checked={checked}
                          onCheckedChange={() => onToggleSelectForPdf(c.id)}
                        />
                        <span className="font-bold text-arrels-ink truncate">{c.name}</span>
                        <span className="text-muted-foreground shrink-0">
                          ({getDistrictName(c.district)})
                        </span>
                      </Label>
                    );
                  })}
              </div>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            {t.close}
          </Button>
          <Button
            type="button"
            disabled={!isOnline || downloading}
            onClick={handleDownload}
          >
            {downloading ? extraCopy.generating : t.pdfDownloadBtn}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
