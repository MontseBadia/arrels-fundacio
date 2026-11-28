'use client';

import React from 'react';
import { Check, ChevronDown } from 'lucide-react';
import type { Lang } from '@/backend/shared/domain/value-objects/Policies';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

/** Banderas en SVG en línea: funcionan sin conexión y no dependen de emojis del sistema. */
function FlagES({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 30 20" className={className} aria-hidden="true">
      <rect width="30" height="20" fill="#AA151B" />
      <rect y="5" width="30" height="10" fill="#F1BF00" />
    </svg>
  );
}

function FlagCA({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 27 18" className={className} aria-hidden="true">
      <rect width="27" height="18" fill="#FCDD09" />
      {[2, 6, 10, 14].map((y) => (
        <rect key={y} y={y} width="27" height="2" fill="#DA121A" />
      ))}
    </svg>
  );
}

function FlagEN({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 60 30" className={className} aria-hidden="true">
      <clipPath id="flag-en-clip">
        <path d="M30,15 h30 v15 z v15 h-30 z h-30 v-15 z v-15 h30 z" />
      </clipPath>
      <rect width="60" height="30" fill="#012169" />
      <path d="M0,0 L60,30 M60,0 L0,30" stroke="#fff" strokeWidth="6" />
      <path d="M0,0 L60,30 M60,0 L0,30" clipPath="url(#flag-en-clip)" stroke="#C8102E" strokeWidth="4" />
      <path d="M30,0 v30 M0,15 h60" stroke="#fff" strokeWidth="10" />
      <path d="M30,0 v30 M0,15 h60" stroke="#C8102E" strokeWidth="6" />
    </svg>
  );
}

export const LANGUAGE_OPTIONS: Array<{
  code: Lang;
  name: string;
  Flag: (p: { className?: string }) => React.ReactElement;
}> = [
  { code: 'es', name: 'Castellano', Flag: FlagES },
  { code: 'ca', name: 'Català', Flag: FlagCA },
  { code: 'en', name: 'English', Flag: FlagEN },
];

interface LanguageSwitcherProps {
  lang: Lang;
  onChange: (lang: Lang) => void;
}

export function LanguageSwitcher({ lang, onChange }: LanguageSwitcherProps) {
  const current = LANGUAGE_OPTIONS.find((o) => o.code === lang) ?? LANGUAGE_OPTIONS[0];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="h-9 gap-2 px-2.5"
          aria-label={`Idioma / Llengua / Language: ${current.name}`}
        >
          <current.Flag className="h-3.5 w-5 rounded-[2px] ring-1 ring-black/10" />
          <span className="text-xs font-semibold uppercase">{current.code}</span>
          <ChevronDown className="h-3.5 w-3.5 opacity-60" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-[11rem]">
        {LANGUAGE_OPTIONS.map(({ code, name, Flag }) => (
          <DropdownMenuItem
            key={code}
            lang={code}
            onSelect={() => onChange(code)}
            className="h-10 gap-3 text-sm"
          >
            <Flag className="h-3.5 w-5 rounded-[2px] ring-1 ring-black/10" />
            <span className="flex-1">{name}</span>
            {code === lang && <Check className="h-4 w-4" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
