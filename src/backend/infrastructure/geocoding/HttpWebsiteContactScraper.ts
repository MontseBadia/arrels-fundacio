import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import type { WebsiteContactScraperPort } from '@/backend/catalog/domain/ports/PlaceContactPort';
import { extractContactsFromHtml } from '@/backend/catalog/domain/services/ContactExtraction';

const MAX_BYTES = 700_000;
const TIMEOUT_MS = 5000;
const MAX_REDIRECTS = 3;
const USER_AGENT =
  'Mozilla/5.0 (compatible; ArrelsGuiaDeCalle/1.0; +https://www.arrelsfundacio.org)';

function isPrivateAddress(ip: string): boolean {
  if (isIP(ip) === 6) {
    const v = ip.toLowerCase();
    if (v === '::1' || v === '::' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe80')) {
      return true;
    }
    const mapped = /::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(v);
    return mapped ? isPrivateAddress(mapped[1]) : false;
  }
  const [a, b] = ip.split('.').map(Number);
  return (
    a === 10 ||
    a === 127 ||
    a === 0 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127) ||
    a >= 224
  );
}

/** Evita SSRF: solo http(s), puertos estándar y hosts que resuelven a IPs públicas. */
async function assertPublicUrl(url: URL): Promise<void> {
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('protocol');
  if (url.port && url.port !== '80' && url.port !== '443') throw new Error('port');
  if (url.username || url.password) throw new Error('credentials');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const addresses = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
  if (addresses.length === 0 || addresses.some((a) => isPrivateAddress(a.address))) {
    throw new Error('private');
  }
}

async function fetchHtml(start: URL): Promise<{ html: string; url: URL } | null> {
  let current = start;
  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    await assertPublicUrl(current);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(current.href, {
        redirect: 'manual',
        signal: controller.signal,
        cache: 'no-store',
        headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,application/xhtml+xml' },
      });
      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location) return null;
        current = new URL(location, current);
        continue;
      }
      if (!res.ok || !(res.headers.get('content-type') ?? '').includes('html') || !res.body) {
        return null;
      }
      const reader = res.body.getReader();
      const chunks: Uint8Array[] = [];
      let total = 0;
      while (total < MAX_BYTES) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        total += value.byteLength;
      }
      await reader.cancel().catch(() => undefined);
      return { html: new TextDecoder().decode(Buffer.concat(chunks)), url: current };
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

/**
 * Lee la web pública del recurso (home y, si existe, su página de contacto)
 * buscando enlaces mailto:/tel: y patrones de email/teléfono.
 */
export class HttpWebsiteContactScraper implements WebsiteContactScraperPort {
  async scrape(website: string): Promise<{ phone?: string; email?: string } | null> {
    try {
      const home = await fetchHtml(new URL(website));
      if (!home) return null;
      const first = extractContactsFromHtml(home.html, home.url);
      let email = first.emails[0];
      let phone = first.phones[0];

      if ((!email || !phone) && first.contactPageUrl) {
        const contact = await fetchHtml(new URL(first.contactPageUrl)).catch(() => null);
        if (contact) {
          const second = extractContactsFromHtml(contact.html, contact.url);
          email ??= second.emails[0];
          phone ??= second.phones[0];
        }
      }
      return email || phone ? { email, phone } : null;
    } catch {
      return null;
    }
  }
}
