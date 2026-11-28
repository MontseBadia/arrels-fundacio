import { isGoogleMapsHost } from '@/backend/catalog/domain/services/GoogleMapsUrl';

const MAX_REDIRECTS = 5;
const TIMEOUT_MS = 5000;

/**
 * Sigue manualmente las redirecciones de un enlace corto de Google Maps
 * (maps.app.goo.gl/…) validando en cada salto que el host siga siendo de Google,
 * para no convertir el endpoint en un proxy abierto (SSRF).
 */
export async function expandGoogleMapsShortLink(url: URL): Promise<URL | null> {
  let current = url;
  for (let i = 0; i < MAX_REDIRECTS; i++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(current.href, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        cache: 'no-store',
      });
      const location = res.headers.get('location');
      if (res.status < 300 || res.status >= 400 || !location) {
        return current.href === url.href ? null : current;
      }
      const next = new URL(location, current);
      if (!isGoogleMapsHost(next.hostname)) return null;
      current = next;
      if (/\/maps(\/|$|\?)/.test(current.pathname + current.search) && !/goo\.gl$/i.test(current.hostname)) {
        return current;
      }
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
  return current.href === url.href ? null : current;
}
