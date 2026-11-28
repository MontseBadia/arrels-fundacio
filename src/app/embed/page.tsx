import React, { Suspense } from 'react';
import { StreetGuideApp } from '@/components/frontoffice/StreetGuideApp';

export default function EmbedPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-arrels-soft text-arrels-ink font-bold text-sm">
          Arrels Fundació · Cargando guía...
        </div>
      }
    >
      <StreetGuideApp embedded={true} />
    </Suspense>
  );
}
