'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import React, { useEffect, useState } from 'react';
import type { Center } from '@/backend/catalog/domain/types';
import {
  CenterEditorForm,
  type CenterFormSubmitPayload,
} from '@/components/backoffice/CenterEditorForm';
import { ArrelsLogo } from '@/components/shared/ArrelsLogo';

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
    <div className="min-h-screen bg-arrels-soft">
      <header className="border-b border-arrels-border bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3.5 sm:px-6">
          <ArrelsLogo />
          <Link href="/" className="text-xs font-medium text-arrels-primary hover:underline">
            Ver Guía de Calle ↗
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        {loading ? (
          <div className="rounded-xl border border-arrels-border bg-white p-8 text-center text-sm text-arrels-muted">
            Cargando datos públicos actuales del recurso...
          </div>
        ) : notFoundMsg ? (
          <div className="rounded-xl border border-red-300 bg-white p-8 text-center">
            <h1 className="font-editorial text-2xl font-bold text-arrels-ink">
              Enlace no disponible
            </h1>
            <p className="mt-2 text-sm text-arrels-muted">{notFoundMsg}</p>
            <div className="mt-6 flex justify-center gap-3">
              <Link
                href="/actualizar/nuevo"
                className="rounded-lg bg-arrels-primary px-4 py-2 text-sm font-semibold text-white hover:bg-arrels-hover"
              >
                Proponer un recurso nuevo
              </Link>
              <Link
                href="/"
                className="rounded-lg border border-arrels-line px-4 py-2 text-sm text-arrels-ink hover:bg-arrels-surface"
              >
                Ir a la guía pública
              </Link>
            </div>
          </div>
        ) : submittedRevisionId ? (
          <div className="rounded-2xl border-2 border-arrels-success bg-white p-8 text-center shadow-sm">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-green-100 text-xl font-bold text-arrels-success-dark">
              ✓
            </div>
            <h1 className="font-editorial text-2xl font-bold text-arrels-ink">
              ¡Actualización recibida!
            </h1>
            <p className="mx-auto mt-2 max-w-xl text-sm text-arrels-muted">
              Hemos guardado tu propuesta para <strong>{center?.name}</strong> en nuestra cola de{' '}
              <strong className="text-arrels-ink">pendientes de validación por el equipo de Arrels</strong>.
              La información publicada en la Guía de Calle no se modificará hasta que sea revisada.
            </p>
            <p className="mt-3 text-xs text-arrels-muted">
              Referencia de envío: <code>{submittedRevisionId}</code>
            </p>
            <div className="mt-6">
              <Link
                href="/"
                className="inline-block rounded-lg bg-arrels-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-arrels-hover"
              >
                Volver a la Guía de Calle
              </Link>
            </div>
          </div>
        ) : center ? (
          <div className="space-y-6">
            <div className="rounded-xl border border-arrels-border bg-white p-5 shadow-sm">
              <span className="inline-block rounded-full bg-arrels-soft px-3 py-0.5 text-xs font-semibold text-arrels-primary">
                Formulario de actualización para entidades
              </span>
              <h1 className="mt-2 font-editorial text-2xl font-bold text-arrels-ink">
                Actualizar ficha pública: {center.name}
              </h1>
              <p className="mt-1 text-sm text-arrels-muted">
                Hemos pre-rellenado los datos públicos actuales de vuestro recurso. Modifica únicamente
                lo que haya cambiado (horarios, servicios, dirección o condiciones de acceso). Los cambios
                quedarán pendientes de validación por Arrels Fundació.
              </p>
            </div>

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
