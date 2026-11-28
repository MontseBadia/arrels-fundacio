'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useState } from 'react';
import { AlertCircle, ArrowLeft, Info, Loader2, LogIn } from 'lucide-react';
import { ArrelsLogo } from '@/components/shared/ArrelsLogo';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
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
        setError(data.error || 'El correo o la contraseña no son correctos');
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
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-muted px-4 py-10">
      <ArrelsLogo />

      <Card className="w-full max-w-sm">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl">Backoffice</CardTitle>
          <CardDescription>Gestión de la Guía de Calle para el equipo de Arrels</CardDescription>
        </CardHeader>

        <form onSubmit={handleSubmit} noValidate={false}>
          <CardContent className="space-y-4">
            {error && (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertTitle>No has podido entrar</AlertTitle>
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="email">Correo electrónico</Label>
              <Input
                id="email"
                type="email"
                required
                autoComplete="email"
                autoFocus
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
              />
            </div>

            <Button type="submit" disabled={loading} size="lg" className="w-full">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}
              {loading ? 'Entrando…' : 'Entrar'}
            </Button>
          </CardContent>
        </form>

        <CardFooter>
          <Alert variant="info">
            <Info className="h-4 w-4" />
            <AlertTitle>Acceso de demostración</AlertTitle>
            <AlertDescription className="font-mono text-xs">
              admin@arrelsfundacio.org / arrels2026
            </AlertDescription>
          </Alert>
        </CardFooter>
      </Card>

      <Button variant="link" size="sm" asChild>
        <Link href="/">
          <ArrowLeft className="h-3.5 w-3.5" />
          Volver a la guía pública
        </Link>
      </Button>
    </main>
  );
}
