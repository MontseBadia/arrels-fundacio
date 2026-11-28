'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useState } from 'react';
import { ArrelsLogo } from '@/components/shared/ArrelsLogo';

export default function BackofficeLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/backoffice/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || 'Credenciales inválidas');
        return;
      }
      router.push('/backoffice');
    } catch {
      setError('No se pudo conectar con el servidor');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-arrels-soft px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-arrels-border bg-white p-8 shadow-md">
        <div className="mb-6 flex flex-col items-center text-center">
          <ArrelsLogo />
          <h1 className="mt-4 font-editorial text-2xl font-bold text-arrels-ink">
            Acceso Backoffice
          </h1>
          <p className="mt-1 text-xs text-arrels-muted">
            Gestión interna de la Guía de Calle · Arrels Fundació
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-800"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="email" className="mb-1 block text-xs font-semibold text-arrels-ink">
              Correo electrónico
            </label>
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nombre@arrelsfundacio.org"
              className="w-full rounded-lg border border-arrels-line px-3 py-2 text-sm text-arrels-ink focus:border-arrels-primary"
            />
          </div>

          <div>
            <label htmlFor="password" className="mb-1 block text-xs font-semibold text-arrels-ink">
              Contraseña
            </label>
            <input
              id="password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-lg border border-arrels-line px-3 py-2 text-sm text-arrels-ink focus:border-arrels-primary"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-arrels-primary px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-arrels-hover disabled:opacity-50"
          >
            {loading ? 'Iniciando sesión...' : 'Entrar al Backoffice'}
          </button>
        </form>

        <div className="mt-6 rounded-lg border border-arrels-border bg-arrels-soft px-3.5 py-2.5 text-xs text-arrels-ink">
          <div className="font-semibold text-arrels-primary">Credenciales demo (MVP):</div>
          <div className="mt-0.5 font-mono text-[11px]">
            admin@arrelsfundacio.org / arrels2026
          </div>
        </div>

        <div className="mt-5 text-center">
          <Link
            href="/"
            className="text-xs font-medium text-arrels-primary underline-offset-4 hover:underline"
          >
            ← Volver a la guía pública
          </Link>
        </div>
      </div>
    </main>
  );
}
