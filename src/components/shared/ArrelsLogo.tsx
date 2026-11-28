import React from 'react';

/**
 * Logo oficial de Arrels Fundació (arrelsfundacio.org).
 * Los PNG de public/brand son siluetas sobre fondo transparente y se usan como máscara CSS,
 * así el logo toma cualquier color de marca sin perder nitidez:
 *  - arrels-logo.png   → símbolo + «arrels fundació» (218×117)
 *  - arrels-symbol.png → solo el símbolo (183×141)
 */
const ASSETS = {
  full: { src: '/brand/arrels-logo.png', ratio: 218 / 117 },
  symbol: { src: '/brand/arrels-symbol.png', ratio: 183 / 141 },
} as const;

interface ArrelsLogoProps {
  /** Versión más pequeña, para cabeceras y barras laterales. */
  compact?: boolean;
  /** Blanco, para fondos oscuros o de color. */
  inverted?: boolean;
  /** `full` (por defecto) incluye el nombre; `symbol` es solo el símbolo. */
  variant?: keyof typeof ASSETS;
  /** Alto en px; si se indica, tiene prioridad sobre `compact`. */
  height?: number;
  className?: string;
}

export function ArrelsLogo({
  compact = false,
  inverted = false,
  variant = 'full',
  height,
  className = '',
}: ArrelsLogoProps) {
  const asset = ASSETS[variant];
  const h = height ?? (variant === 'symbol' ? (compact ? 22 : 30) : compact ? 40 : 60);
  const mask = `url(${asset.src}) center / contain no-repeat`;

  return (
    <span
      role="img"
      aria-label="Arrels Fundació"
      className={`inline-block shrink-0 select-none ${inverted ? 'bg-white' : 'bg-arrels-primary'} ${className}`}
      style={{
        height: h,
        width: Math.round(h * asset.ratio),
        WebkitMask: mask,
        mask,
      }}
    />
  );
}
