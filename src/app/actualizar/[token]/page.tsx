'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import React, { useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import type { Center } from '@/backend/catalog/domain/types';
import {
  CenterEditorForm,
  type CenterFormSubmitPayload,
} from '@/components/backoffice/CenterEditorForm';
import { ArrelsLogo } from '@/components/shared/ArrelsLogo';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

export default function ExternalEditFormPage() {
  const params = useParams<{ token: string }>();
  const token = params.token;

  const [center, setCenter] = useState<Center | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFoundMsg, setNotFoundMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedRevisionId, setSubmittedRevisionId] = useState<string | null>(null);

  useEffect(() => {
    async function fetchPublicForm() {
      setLoading(true);
      try {
        const res = await fetch(`/api/external/form/${encodeURIComponent(token)}`);
        const json = (await res.json()) as { center?: Center; error?: string };
        if (!res.ok || !json.center) {
          setNotFoundMsg(
            json.error || 'Este enlace de actualización no es válido o ha sido revocado por Arrels.'
          );
          return;
        }
        setCenter(json.center);
      } catch {
        setNotFoundMsg('No se pudo cargar el formulario de actualización.');
      } finally {
        setLoading(false);
      }
    }
    void fetchPublicForm();
  }, [token]);

  async function handleSubmit(payload: CenterFormSubmitPayload) {
    setSubmitting(true);
    try {
      const res = await fetch(`/api/external/form/${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          center: payload.center,
          reviewNote: payload.reviewNote || null,
          submittedBy: payload.center.name,
        }),
      });
      const json = (await res.json()) as { revision?: { id: string }; error?: string };
      if (!res.ok || !json.revision) {
        throw new Error(json.error || 'No se pudo enviar la propuesta');
      }
      setSubmittedRevisionId(json.revision.id);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-secondary">
      <header className="border-b border-border bg-background">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3.5 sm:px-6">
          <ArrelsLogo />
          <Button variant="link" size="sm" asChild>
            <Link href="/">
              Ver Guía de Calle
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        {loading ? (
          <Card>
            <CardContent className="p-8 text-center text-sm text-muted-foreground">
              Cargando datos públicos actuales del recurso...
            </CardContent>
          </Card>
        ) : notFoundMsg ? (
          <Card className="border-red-300">
            <CardContent className="p-8 text-center">
              <h1 className="font-editorial text-2xl font-bold text-foreground">
                Enlace no disponible
              </h1>
              <p className="mt-2 text-sm text-muted-foreground">{notFoundMsg}</p>
              <div className="mt-6 flex justify-center gap-3">
                <Button asChild>
                  <Link href="/actualizar/nuevo">Proponer un recurso nuevo</Link>
                </Button>
                <Button variant="outline" asChild>
                  <Link href="/">Ir a la guía pública</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : submittedRevisionId ? (
          <Card className="border-2 border-arrels-success">
            <CardContent className="p-8 text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-green-100 text-xl font-bold text-arrels-success-dark">
                ✓
              </div>
              <h1 className="font-editorial text-2xl font-bold text-foreground">
                ¡Actualización recibida!
              </h1>
              <p className="mx-auto mt-2 max-w-xl text-sm text-muted-foreground">
                Hemos guardado tu propuesta para <strong>{center?.name}</strong> en nuestra cola de{' '}
                <strong className="text-foreground">
                  pendientes de validación por el equipo de Arrels
                </strong>
                . La información publicada en la Guía de Calle no se modificará hasta que sea revisada.
              </p>
              <p className="mt-3 text-xs text-muted-foreground">
                Referencia de envío: <code>{submittedRevisionId}</code>
              </p>
              <div className="mt-6">
                <Button asChild size="lg">
                  <Link href="/">Volver a la Guía de Calle</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : center ? (
          <div className="space-y-6">
            <Card>
              <CardContent className="p-5">
                <Badge variant="secondary">Formulario de actualización para entidades</Badge>
                <h1 className="mt-2 font-editorial text-2xl font-bold text-foreground">
                  Actualizar ficha pública: {center.name}
                </h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  Hemos pre-rellenado los datos públicos actuales de vuestro recurso. Modifica únicamente
                  lo que haya cambiado (horarios, servicios, dirección o condiciones de acceso). Los cambios
                  quedarán pendientes de validación por Arrels Fundació.
                </p>
              </CardContent>
            </Card>

            <CenterEditorForm
              mode="external_edit"
              initialCenter={center}
              submitting={submitting}
              onSubmitAction={handleSubmit}
            />
          </div>
        ) : null}
      </main>
    </div>
  );
}
