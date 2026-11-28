import type { RevisionSource, RevisionStatus } from '@/backend/catalog/domain/types';
import type { CenterStatus } from '@/backend/shared/domain/value-objects/Policies';
import type { BadgeProps } from '@/components/ui/badge';

type BadgeVariant = NonNullable<BadgeProps['variant']>;

export const CENTER_STATUS_LABELS: Record<CenterStatus, string> = {
  active: 'Publicado',
  inactive: 'Desactivado',
  draft_only: 'Borrador',
};

export const CENTER_STATUS_VARIANT: Record<CenterStatus, BadgeVariant> = {
  active: 'success',
  inactive: 'outline',
  draft_only: 'secondary',
};

export const REVISION_STATUS_LABELS: Record<RevisionStatus, string> = {
  pending_review: 'Pendiente',
  draft: 'Borrador',
  approved: 'Aprobada',
  rejected: 'Rechazada',
};

export const REVISION_STATUS_VARIANT: Record<RevisionStatus, BadgeVariant> = {
  pending_review: 'warning',
  draft: 'secondary',
  approved: 'success',
  rejected: 'outline',
};

export const SOURCE_LABELS: Record<RevisionSource, string> = {
  external_form: 'Formulario de la entidad',
  internal: 'Equipo Arrels',
  excel_import: 'Importación Excel',
};

/** Días tras los que una ficha se considera desactualizada. */
export const STALE_REVIEW_DAYS = 180;

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('es-ES', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function daysSince(iso: string | null | undefined): number | null {
  if (!iso) return null;
  return Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
}

/** "hoy", "hace 3 días", "hace 2 meses"… */
export function formatRelative(iso: string | null | undefined): string {
  const days = daysSince(iso);
  if (days === null) return 'Nunca';
  if (days <= 0) return 'Hoy';
  if (days === 1) return 'Ayer';
  if (days < 30) return `Hace ${days} días`;
  const months = Math.floor(days / 30);
  if (months < 12) return months === 1 ? 'Hace 1 mes' : `Hace ${months} meses`;
  const years = Math.floor(months / 12);
  return years === 1 ? 'Hace 1 año' : `Hace ${years} años`;
}

export function isStale(iso: string | null | undefined): boolean {
  const days = daysSince(iso);
  return days === null || days > STALE_REVIEW_DAYS;
}
