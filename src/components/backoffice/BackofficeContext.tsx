'use client';

import { useRouter } from 'next/navigation';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export interface BackofficeUser {
  id: string;
  email: string;
  name: string;
  role: string;
}

interface BackofficeContextValue {
  user: BackofficeUser;
  pendingCount: number;
  /** Vuelve a contar las revisiones pendientes (badge del menú). */
  refreshPendingCount: () => Promise<void>;
  /** fetch que redirige al login si la sesión ha caducado. */
  apiFetch: (input: string, init?: RequestInit) => Promise<Response>;
}

const BackofficeContext = createContext<BackofficeContextValue | null>(null);

export function useBackoffice(): BackofficeContextValue {
  const ctx = useContext(BackofficeContext);
  if (!ctx) throw new Error('useBackoffice debe usarse dentro de <BackofficeProvider>');
  return ctx;
}

interface BackofficeProviderProps {
  children: React.ReactNode;
  /** Se muestra mientras se verifica la sesión. */
  fallback: React.ReactNode;
}

export function BackofficeProvider({ children, fallback }: BackofficeProviderProps) {
  const router = useRouter();
  const [user, setUser] = useState<BackofficeUser | null>(null);
  const [pendingCount, setPendingCount] = useState(0);

  const apiFetch = useCallback(
    async (input: string, init?: RequestInit) => {
      const res = await fetch(input, init);
      if (res.status === 401) router.push('/backoffice/login');
      return res;
    },
    [router]
  );

  const refreshPendingCount = useCallback(async () => {
    const res = await apiFetch('/api/backoffice/revisions?status=pending_review');
    if (!res.ok) return;
    const json = (await res.json()) as { revisions?: unknown[] };
    setPendingCount(json.revisions?.length ?? 0);
  }, [apiFetch]);

  useEffect(() => {
    let active = true;
    void (async () => {
      const res = await apiFetch('/api/backoffice/auth/me');
      if (!res.ok || !active) return;
      const data = (await res.json()) as { user: BackofficeUser };
      setUser(data.user);
    })();
    return () => {
      active = false;
    };
  }, [apiFetch]);

  useEffect(() => {
    if (user) void refreshPendingCount();
  }, [user, refreshPendingCount]);

  const value = useMemo(
    () => (user ? { user, pendingCount, refreshPendingCount, apiFetch } : null),
    [user, pendingCount, refreshPendingCount, apiFetch]
  );

  if (!value) return <>{fallback}</>;
  return <BackofficeContext.Provider value={value}>{children}</BackofficeContext.Provider>;
}
