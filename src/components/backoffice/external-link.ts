import { toast } from 'sonner';

type ApiFetch = (input: string, init?: RequestInit) => Promise<Response>;

export function externalFormUrl(token: string): string {
  return `${window.location.origin}/actualizar/${token}`;
}

/**
 * Copia el enlace del formulario externo de un centro. Si aún no tiene token, lo genera.
 * Devuelve true si se ha creado un token nuevo (para refrescar la vista).
 */
export async function copyExternalLink(
  apiFetch: ApiFetch,
  centerId: string,
  existingToken: string | null
): Promise<boolean> {
  let token = existingToken;
  let created = false;
  if (!token) {
    const res = await apiFetch(`/api/backoffice/centers/${centerId}/token`, { method: 'POST' });
    if (!res.ok) {
      toast.error('No se pudo generar el enlace para la entidad');
      return false;
    }
    token = ((await res.json()) as { externalEditToken: string }).externalEditToken;
    created = true;
  }
  const url = externalFormUrl(token);
  try {
    await navigator.clipboard.writeText(url);
    toast.success('Enlace copiado', {
      description: 'Envíalo a la entidad para que actualice sus datos sin necesidad de cuenta.',
    });
  } catch {
    toast.message('Enlace para la entidad', { description: url });
  }
  return created;
}
