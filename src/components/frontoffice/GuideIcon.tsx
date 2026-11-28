import React from 'react';
import { BedDouble, Info, ShieldCheck } from 'lucide-react';
import type { ServiceCategory } from '@/backend/shared/domain/value-objects/Policies';

/**
 * Pictogramas oficiales de la guía práctica de Arrels (arrelsfundacio.org/es/guia-practica/).
 * Originales: chinchetas negras con glifo blanco (public/icons/guide, usadas por el PDF).
 * En la interfaz se usan por defecto en el rojo de marca (public/icons/guide/color).
 * Para categorías sin pictograma oficial (dormir, otros, servicios sociales) se dibuja
 * una chincheta equivalente con un icono Lucide para mantener el mismo lenguaje visual.
 */
export type GuideIconKind = ServiceCategory | 'women' | 'pets' | 'aggression' | 'social';

const GUIDE_ICON_FILE: Partial<Record<GuideIconKind, string>> = {
  descansar: 'descansar',
  alimentacion: 'comer',
  higiene: 'duchas',
  consigna: 'consigna',
  asesoramiento: 'drets',
  insercion_laboral: 'trabajo',
  drogodependencias: 'drogas',
  atencion_sanitaria: 'sanitaria',
  women: 'mujeres',
  pets: 'mascotas',
  aggression: 'agresion',
};

function iconSet(dir: string): Partial<Record<GuideIconKind, string>> {
  return Object.fromEntries(
    Object.entries(GUIDE_ICON_FILE).map(([kind, file]) => [kind, `${dir}/${file}.png`]),
  ) as Partial<Record<GuideIconKind, string>>;
}

/** Tono del pictograma: brand = rojo Arrels (#8A2003), ink = negro original, white = chincheta blanca (sobre fondos oscuros). */
export type GuideIconTone = 'brand' | 'ink' | 'white';

export const GUIDE_ICON_BRAND = '#8A2003';
export const GUIDE_ICON_INK = '#1D1D1B';

/** Pictogramas en el rojo de marca (por defecto en la interfaz). */
export const GUIDE_ICON_SRC = iconSet('/icons/guide/color');
/** Pictogramas negros originales (los usa también el PDF). */
export const GUIDE_ICON_SRC_INK = iconSet('/icons/guide');

export const ALL_GUIDE_ICON_URLS = [
  ...Object.values(GUIDE_ICON_SRC),
  ...Object.values(GUIDE_ICON_SRC_INK),
] as string[];

/** Glifo Lucide de respaldo, en SVG string, para usar dentro de marcadores Leaflet (HTML). */
export const FALLBACK_GLYPH_SVG: Partial<Record<GuideIconKind, string>> = {
  dormir:
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 20v-8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v8"/><path d="M4 10V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4"/><path d="M12 4v6"/><path d="M2 18h20"/></svg>',
  otros:
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>',
  social:
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/></svg>',
};

interface GuideIconProps {
  kind: GuideIconKind;
  /** Tamaño en px del lado mayor. */
  size?: number;
  className?: string;
  /** brand (rojo, por defecto) · ink (negro) · white (invertido, para chips activos oscuros). */
  tone?: GuideIconTone;
}

/** Pictograma Arrels. Decorativo: acompáñalo siempre de texto. */
export function GuideIcon({ kind, size = 40, className = '', tone = 'brand' }: GuideIconProps) {
  const src = tone === 'brand' ? GUIDE_ICON_SRC[kind] : GUIDE_ICON_SRC_INK[kind];
  const width = Math.round(size * (86 / 96));
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return (
      <img
        src={src}
        alt=""
        aria-hidden="true"
        width={width}
        height={size}
        className={`shrink-0 select-none ${tone === 'white' ? 'invert' : ''} ${className}`}
        draggable={false}
      />
    );
  }
  const Glyph = kind === 'dormir' ? BedDouble : kind === 'social' ? ShieldCheck : Info;
  const pinColor = tone === 'white' ? '#FFFFFF' : tone === 'ink' ? GUIDE_ICON_INK : GUIDE_ICON_BRAND;
  const glyphColor = tone === 'white' ? GUIDE_ICON_INK : '#FFFFFF';
  // Réplica de la chincheta: círculo + pico inferior
  return (
    <span
      aria-hidden="true"
      className={`relative inline-flex shrink-0 select-none ${className}`}
      style={{ width, height: size }}
    >
      <span
        className="absolute left-0 top-0 flex items-center justify-center rounded-full"
        style={{ width, height: width, backgroundColor: pinColor }}
      >
        <Glyph style={{ width: width * 0.5, height: width * 0.5, color: glyphColor }} strokeWidth={2} />
      </span>
      <span
        className="absolute left-1/2 -translate-x-1/2"
        style={{
          backgroundColor: pinColor,
          bottom: 0,
          width: width * 0.22,
          height: size - width + width * 0.12,
          clipPath: 'polygon(0 0, 100% 0, 50% 100%)',
        }}
      />
    </span>
  );
}
