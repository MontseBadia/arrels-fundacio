'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useState } from 'react';
import { ExternalLink, LogOut } from 'lucide-react';
import { ArrelsLogo } from '@/components/shared/ArrelsLogo';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';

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

export function BackofficeHeader({ user }: BackofficeHeaderProps) {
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
    <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <Link href="/backoffice" className="flex items-center gap-3">
            <ArrelsLogo compact />
            <Badge variant="secondary" className="hidden sm:inline-flex">
              Backoffice · Guía de Calle
            </Badge>
          </Link>
        </div>

        <nav className="flex flex-wrap items-center gap-2 sm:gap-3" aria-label="Navegación Backoffice">
          <Button variant="ghost" size="sm" asChild>
            <Link href="/">
              Guía pública
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </Button>

          {user && (
            <>
              <Separator orientation="vertical" className="hidden h-6 sm:block" />
              <div className="flex items-center gap-2.5">
                <div className="hidden text-right text-xs md:block">
                  <div className="font-semibold text-foreground">{user.name}</div>
                  <div className="text-muted-foreground">{user.email}</div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleLogout}
                  disabled={loggingOut}
                >
                  <LogOut className="h-3.5 w-3.5" />
                  {loggingOut ? 'Saliendo...' : 'Cerrar sesión'}
                </Button>
              </div>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
