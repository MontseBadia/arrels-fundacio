'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import type { Center } from '@/backend/catalog/domain/types';
import { BackofficeHeader, type BackofficeUser } from '@/components/backoffice/BackofficeHeader';
import {
  CenterEditorForm,
  type CenterFormSubmitPayload,
} from '@/components/backoffice/CenterEditorForm';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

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

export default function NewCenterPage() {
  const router = useRouter();
  const [user, setUser] = useState<BackofficeUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    async function checkAuth() {
      const res = await fetch('/api/backoffice/auth/me');
      if (res.status === 401) {
        router.push('/backoffice/login');
        return;
      }
      const data = (await res.json()) as { user: BackofficeUser };
      setUser(data.user);
      setLoading(false);
    }
    void checkAuth();
  }, [router]);

  async function handleSubmit(
    payload: CenterFormSubmitPayload,
    action: 'draft' | 'pending_review' | 'publish' | 'external_submit'
  ) {
    setSubmitting(true);
    try {
      const mode = action === 'external_submit' ? 'pending_review' : action;
      const res = await fetch('/api/backoffice/centers', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          mode,
          center: payload.center,
          internal: payload.internal,
          reviewNote: payload.reviewNote || null,
        }),
      });
      const json = (await res.json()) as {
        center?: { id: string };
        revision?: { id: string } | null;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || 'No se pudo crear el centro');
      }
      if (json.center?.id) {
        router.push(`/backoffice/centers/${json.center.id}`);
      } else {
        router.push('/backoffice');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-muted">
      <BackofficeHeader user={user} activeNav="new-center" />
      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
        <div className="mb-4">
          <Button variant="link" size="sm" asChild className="px-0">
            <Link href="/backoffice">
              <ArrowLeft className="h-3.5 w-3.5" />
              Volver al Backoffice
            </Link>
          </Button>
          <h1 className="mt-2 font-editorial text-3xl font-bold text-foreground">
            Alta de nuevo recurso / entidad
          </h1>
          <p className="text-sm text-muted-foreground">
            Completa la ficha pública, los datos confidenciales de llamada y sus servicios.
          </p>
        </div>

        {loading ? (
          <Card>
            <CardContent className="p-8 text-center text-sm text-muted-foreground">
              Cargando editor...
            </CardContent>
          </Card>
        ) : (
          <CenterEditorForm
            mode="backoffice"
            initialCenter={EMPTY_CENTER}
            submitting={submitting}
            layout="accordion"
            onSubmitAction={handleSubmit}
          />
        )}
      </main>
    </div>
  );
}
