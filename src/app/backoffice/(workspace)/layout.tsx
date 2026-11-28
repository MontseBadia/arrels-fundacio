'use client';

import React from 'react';
import { BackofficeProvider } from '@/components/backoffice/BackofficeContext';
import { BackofficeShell } from '@/components/backoffice/BackofficeShell';
import { Skeleton } from '@/components/ui/skeleton';

function SessionFallback() {
  return (
    <div className="flex min-h-screen bg-muted" aria-busy="true" aria-label="Verificando sesión">
      <div className="hidden w-64 flex-col gap-3 border-r border-border bg-sidebar p-4 md:flex">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="mt-4 h-8 w-full" />
        <Skeleton className="h-8 w-full" />
        <Skeleton className="h-8 w-full" />
      </div>
      <div className="flex-1 space-y-6 p-6">
        <Skeleton className="h-8 w-72" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
        <Skeleton className="h-80" />
      </div>
    </div>
  );
}

export default function BackofficeWorkspaceLayout({ children }: { children: React.ReactNode }) {
  return (
    <BackofficeProvider fallback={<SessionFallback />}>
      <BackofficeShell>{children}</BackofficeShell>
    </BackofficeProvider>
  );
}
