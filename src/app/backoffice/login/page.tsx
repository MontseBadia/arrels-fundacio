'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useState } from 'react';
import { ArrowLeft, Lock } from 'lucide-react';
import { ArrelsLogo } from '@/components/shared/ArrelsLogo';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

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
    <main className="flex min-h-screen flex-col items-center justify-center bg-secondary px-4 py-10">
      <Card className="w-full max-w-md shadow-md">
        <CardHeader className="items-center text-center">
          <ArrelsLogo />
          <CardTitle className="pt-3 text-2xl">Acceso Backoffice</CardTitle>
          <CardDescription>
            Gestión interna de la Guía de Calle · Arrels Fundació
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-800"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="email">Correo electrónico</Label>
              <Input
                id="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nombre@arrelsfundacio.org"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password">Contraseña</Label>
              <Input
                id="password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
              />
            </div>

            <Button type="submit" disabled={loading} size="lg" className="w-full">
              <Lock className="h-4 w-4" />
              {loading ? 'Iniciando sesión...' : 'Entrar al Backoffice'}
            </Button>
          </form>

          <div className="rounded-lg border border-border bg-secondary px-3.5 py-2.5 text-xs text-foreground">
            <div className="font-semibold text-primary">Credenciales demo (MVP):</div>
            <div className="mt-0.5 font-mono text-[11px]">
              admin@arrelsfundacio.org / arrels2026
            </div>
          </div>

          <div className="pt-1 text-center">
            <Button variant="link" size="sm" asChild>
              <Link href="/">
                <ArrowLeft className="h-3.5 w-3.5" />
                Volver a la guía pública
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </main>
  );
}
