import React from 'react';

interface ArrelsLogoProps {
  compact?: boolean;
  inverted?: boolean;
}

export function ArrelsLogo({ compact = false, inverted = false }: ArrelsLogoProps) {
  const strokeColor = inverted ? '#FFFFFF' : '#8A2003';
  const textColor = inverted ? 'text-white' : 'text-arrels-ink';

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <svg
        width={compact ? 28 : 36}
        height={compact ? 28 : 36}
        viewBox="0 0 40 40"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M6 20L20 7L34 20"
          stroke={strokeColor}
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M20 14V34M12 24C12 20 16 18 20 22C24 18 28 20 28 24M14 33C16 29 24 29 26 33"
          stroke={strokeColor}
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <div className="leading-tight">
        <span className={`font-editorial font-bold tracking-tight ${compact ? 'text-base' : 'text-lg'} ${textColor}`}>
          arrels <span className={inverted ? 'text-white/90 font-normal' : 'text-arrels-primary font-normal'}>fundació</span>
        </span>
      </div>
    </div>
  );
}
