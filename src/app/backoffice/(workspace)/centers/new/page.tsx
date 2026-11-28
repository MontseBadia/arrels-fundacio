'use client';

import { useRouter } from 'next/navigation';
import React, { useState } from 'react';
import { toast } from 'sonner';
import type { Center } from '@/backend/catalog/domain/types';
import { useBackoffice } from '@/components/backoffice/BackofficeContext';
import {
  CenterEditorForm,
  type CenterFormAction,
  type CenterFormSubmitPayload,
} from '@/components/backoffice/CenterEditorForm';
import { PageBody, PageHeader } from '@/components/backoffice/PageHeader';

const EMPTY_CENTER: Center = {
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
  services: [],
};

const SUCCESS_COPY: Record<Exclude<CenterFormAction, 'external_submit'>, string> = {
  publish: 'Centro creado y publicado en la guía',
  pending_review: 'Centro creado y enviado a revisión',
  draft: 'Centro guardado como borrador',
};

export default function NewCenterPage() {
  const router = useRouter();
  const { apiFetch, refreshPendingCount } = useBackoffice();
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(payload: CenterFormSubmitPayload, action: CenterFormAction) {
    setSubmitting(true);
    try {
      const mode = action === 'external_submit' ? 'pending_review' : action;
      const res = await apiFetch('/api/backoffice/centers', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          mode,
          center: payload.center,
          internal: payload.internal,
          reviewNote: payload.reviewNote || null,
        }),
      });
      const json = (await res.json()) as { center?: { id: string }; error?: string };
      if (!res.ok) throw new Error(json.error || 'No se pudo crear el centro');
      toast.success(SUCCESS_COPY[mode]);
      void refreshPendingCount();
      router.push(json.center?.id ? `/backoffice/centers/${json.center.id}` : '/backoffice/centers');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: 'Resumen', href: '/backoffice' },
          { label: 'Centros', href: '/backoffice/centers' },
          { label: 'Nuevo centro' },
        ]}
        title="Nuevo centro"
        description="Empieza pegando el enlace de Google Maps: rellenamos la dirección y los contactos por ti."
      />
      <PageBody>
        <CenterEditorForm
          mode="backoffice"
          initialCenter={EMPTY_CENTER}
          submitting={submitting}
          onSubmitAction={handleSubmit}
        />
      </PageBody>
    </>
  );
}
