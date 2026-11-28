'use client';

import Link from 'next/link';
import React, { useState } from 'react';
import type { Center } from '@/backend/catalog/domain/types';
import {
  CenterEditorForm,
  type CenterFormSubmitPayload,
} from '@/components/backoffice/CenterEditorForm';
import { ArrelsLogo } from '@/components/shared/ArrelsLogo';

const EMPTY_EXTERNAL_CENTER: Center = {
  id: '',
  name: '',
  address: '',
  postalCode: '',
  city: 'Barcelona',
  latitude: null,
  longitude: null,
  district: 'ciutat-vella',
  publicTransport: '',
  googleMapsUrl: '',
  publicPhone: '',
  publicEmail: '',
  publicWebsite: '',
  socialServicesBlock: 'none',
  status: 'active',
  services: [
    {
      id: 'srv-initial-1',
      category: 'alimentacion',
      subServices: [],
      accessType: 'direct_access',
      status: 'active',
      schedule: { is24h: false, slots: [] },
      appointmentPolicy: 'none',
      womenPolicy: 'none',
      petPolicy: 'not_allowed',
    },
  ],
};

export default function ExternalNewCenterPage() {
  const [submitting, setSubmitting] = useState(false);
  const [submittedId, setSubmittedId] = useState<string | null>(null);
  const [submittedName, setSubmittedName] = useState('');

  async function handleSubmit(payload: CenterFormSubmitPayload) {
    setSubmitting(true);
    try {
      const res = await fetch('/api/external/form/new', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          center: payload.center,
          internal: payload.internal,
          reviewNote: payload.reviewNote || null,
          submittedBy: payload.center.name,
        }),
      });
      const json = (await res.json()) as { revision?: { id: string }; error?: string };
      if (!res.ok || !json.revision) {
        throw new Error(json.error || 'No se pudo enviar la propuesta');
      }
      setSubmittedName(payload.center.name);
      setSubmittedId(json.revision.id);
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
        {submittedId ? (
          <div className="rounded-2xl border-2 border-arrels-success bg-white p-8 text-center shadow-sm">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-green-100 text-xl font-bold text-arrels-success-dark">
              ✓
            </div>
            <h1 className="font-editorial text-2xl font-bold text-arrels-ink">
              ¡Propuesta de nuevo recurso enviada!
            </h1>
            <p className="mx-auto mt-2 max-w-xl text-sm text-arrels-muted">
              Gracias por compartir los datos de <strong>{submittedName}</strong>. El equipo de Arrels
              revisará la propuesta (referencia <code>{submittedId}</code>) antes de publicarla en la Guía de Calle.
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
        ) : (
          <div className="space-y-6">
            <div className="rounded-xl border border-arrels-border bg-white p-5 shadow-sm">
              <span className="inline-block rounded-full bg-arrels-soft px-3 py-0.5 text-xs font-semibold text-arrels-primary">
                Alta nueva · Guía de Calle Barcelona
              </span>
              <h1 className="mt-2 font-editorial text-2xl font-bold text-arrels-ink">
                Proponer un nuevo recurso para la Guía de Calle
              </h1>
              <p className="mt-1 text-sm text-arrels-muted">
                Si vuestra entidad ofrece un servicio en Barcelona para personas en situación de calle,
                rellena este formulario sin necesidad de crear cuenta. Nuestro equipo validará la información antes de publicarla.
              </p>
            </div>

            <CenterEditorForm
              mode="external_new"
              initialCenter={EMPTY_EXTERNAL_CENTER}
              submitting={submitting}
              onSubmitAction={handleSubmit}
            />
          </div>
        )}
      </main>
    </div>
  );
}
