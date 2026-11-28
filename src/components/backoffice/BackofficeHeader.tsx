'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useState } from 'react';
import { ArrelsLogo } from '@/components/shared/ArrelsLogo';

export interface BackofficeUser {
  id: string;
  email: string;
  name: string;
  role: string;
}

interface BackofficeHeaderProps {
  user?: BackofficeUser | null;
  activeNav?: 'dashboard' | 'new-center' | 'review' | 'center-detail';
}

export function BackofficeHeader({ user, activeNav }: BackofficeHeaderProps) {
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch('/api/backoffice/auth/logout', { method: 'POST' });
    } finally {
      router.push('/backoffice/login');
    }
  }

  return (
    <header className="sticky top-0 z-30 border-b border-arrels-border bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-4">
          <Link href="/backoffice" className="flex items-center gap-3">
            <ArrelsLogo compact />
            <span className="hidden rounded-full border border-arrels-border bg-arrels-soft px-2.5 py-0.5 text-xs font-semibold text-arrels-primary sm:inline-block">
              Backoffice · Guía de Calle
            </span>
          </Link>
        </div>

        <nav className="flex flex-wrap items-center gap-2 sm:gap-3" aria-label="Navegación Backoffice">
          <Link
            href="/backoffice"
            className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
              activeNav === 'dashboard'
                ? 'bg-arrels-primary text-white'
                : 'text-arrels-ink hover:bg-arrels-soft'
            }`}
          >
            Panel principal
          </Link>
          <Link
            href="/backoffice/centers/new"
            className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
              activeNav === 'new-center'
                ? 'bg-arrels-primary text-white'
                : 'border border-arrels-primary text-arrels-primary hover:bg-arrels-soft'
            }`}
          >
            + Nuevo centro
          </Link>
          <Link
            href="/actualizar/nuevo"
            target="_blank"
            className="rounded-md border border-arrels-border px-3 py-1.5 text-sm text-arrels-ink hover:bg-arrels-soft"
          >
            Enlace alta externa ↗
          </Link>
          <Link
            href="/"
            className="rounded-md px-3 py-1.5 text-sm text-arrels-muted hover:bg-arrels-surface hover:text-arrels-ink"
          >
            Guía pública ↗
          </Link>

          {user && (
            <div className="flex items-center gap-2 border-l border-arrels-line pl-3">
              <div className="hidden text-right text-xs md:block">
                <div className="font-semibold text-arrels-ink">{user.name}</div>
                <div className="text-arrels-muted">{user.email}</div>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                className="rounded-md border border-arrels-line bg-arrels-surface px-2.5 py-1.5 text-xs font-medium text-arrels-ink hover:bg-arrels-soft disabled:opacity-50"
              >
                {loggingOut ? 'Saliendo...' : 'Cerrar sesión'}
              </button>
            </div>
          )}
        </nav>
      </div>
    </header>
  );
}
