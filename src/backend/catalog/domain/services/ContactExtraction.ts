/**
 * Funciones puras para normalizar y extraer datos de contacto (sin red).
 */

export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const STOPWORDS = new Set([
  'de', 'del', 'la', 'el', 'les', 'los', 'las', 'i', 'y', 'a', 'en', 'per', 'para', 'the', 'd', 'l',
]);

function tokens(value: string): Set<string> {
  return new Set(
    normalizeText(value)
      .split(' ')
      .filter((t) => t.length > 1 && !STOPWORDS.has(t))
  );
}

/** Similitud 0..1 entre dos nombres (solapamiento de palabras significativas). */
export function nameSimilarity(a: string, b: string): number {
  const ta = tokens(a);
  const tb = tokens(b);
  if (ta.size === 0 || tb.size === 0) return 0;
  let shared = 0;
  for (const t of ta) if (tb.has(t)) shared++;
  return shared / Math.min(ta.size, tb.size);
}

/** Distancia aproximada en metros (equirectangular, suficiente a escala urbana). */
export function distanceMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const rad = Math.PI / 180;
  const x = (lng2 - lng1) * rad * Math.cos(((lat1 + lat2) / 2) * rad);
  const y = (lat2 - lat1) * rad;
  return Math.sqrt(x * x + y * y) * 6371000;
}

/** Normaliza teléfonos españoles a «93 123 45 67» / «+34 …» si no es nacional. */
export function normalizePhone(raw: string): string | undefined {
  const cleaned = raw.replace(/^tel:/i, '').replace(/%20/g, ' ').split(/[;,/]/)[0];
  let digits = cleaned.replace(/[^\d+]/g, '');
  if (digits.startsWith('0034')) digits = `+34${digits.slice(4)}`;
  if (digits.startsWith('+34')) digits = digits.slice(3);
  else if (digits.startsWith('34') && digits.length === 11) digits = digits.slice(2);
  if (/^[6789]\d{8}$/.test(digits)) {
    return digits[0] === '9'
      ? `${digits.slice(0, 2)} ${digits.slice(2, 5)} ${digits.slice(5, 7)} ${digits.slice(7)}`
      : `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
  }
  if (/^\+\d{8,15}$/.test(digits)) return digits;
  return undefined;
}

const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;
const EMAIL_JUNK =
  /\.(png|jpe?g|gif|svg|webp|css|js)$|@(example|sentry|wixpress|domain|email|yourdomain|test)\.|^(no-?reply|noreply|webmaster|wordpress)@/i;

export function normalizeEmail(raw: string): string | undefined {
  const value = raw.replace(/^mailto:/i, '').split('?')[0].trim().toLowerCase();
  try {
    const decoded = decodeURIComponent(value);
    return /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(decoded) && !EMAIL_JUNK.test(decoded)
      ? decoded
      : undefined;
  } catch {
    return undefined;
  }
}

export function normalizeWebsite(raw: string): string | undefined {
  const value = raw.trim().split(/[;\s]/)[0];
  if (!value) return undefined;
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return undefined;
    return url.href.replace(/\/$/, '');
  } catch {
    return undefined;
  }
}

function hostRoot(host: string): string {
  return host.replace(/^www\./, '').toLowerCase();
}

export interface HtmlContactExtraction {
  emails: string[];
  phones: string[];
  contactPageUrl?: string;
}

/** Extrae emails, teléfonos y un posible enlace a «Contacto» del HTML de una web. */
export function extractContactsFromHtml(html: string, pageUrl: URL): HtmlContactExtraction {
  const emails = new Set<string>();
  const phones = new Set<string>();

  for (const m of html.matchAll(/href\s*=\s*["']mailto:([^"'?]+)/gi)) {
    const e = normalizeEmail(m[1]);
    if (e) emails.add(e);
  }
  for (const m of html.matchAll(/href\s*=\s*["']tel:([^"']+)/gi)) {
    const p = normalizePhone(m[1]);
    if (p) phones.add(p);
  }

  const text = html
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&#64;|&commat;/g, '@');

  for (const m of text.matchAll(EMAIL_RE)) {
    const e = normalizeEmail(m[0]);
    if (e) emails.add(e);
  }
  for (const m of text.matchAll(/(?:\+34[\s.-]?)?\b[6789]\d{2}(?:[\s.-]?\d{2,3}){3}\b/g)) {
    const p = normalizePhone(m[0]);
    if (p) phones.add(p);
  }

  let contactPageUrl: string | undefined;
  for (const m of html.matchAll(/<a\b[^>]*href\s*=\s*["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const label = normalizeText(m[2].replace(/<[^>]+>/g, ' '));
    const href = m[1];
    if (/contact|contacte|contacto/.test(label) || /contact/i.test(href)) {
      try {
        const candidate = new URL(href, pageUrl);
        if (hostRoot(candidate.hostname) === hostRoot(pageUrl.hostname) && candidate.href !== pageUrl.href) {
          contactPageUrl = candidate.href;
          break;
        }
      } catch {
        /* enlace inválido */
      }
    }
  }

  // Prioriza emails del propio dominio de la web.
  const root = hostRoot(pageUrl.hostname);
  const sortedEmails = [...emails].sort(
    (a, b) => Number(b.endsWith(`@${root}`)) - Number(a.endsWith(`@${root}`))
  );
  // Prioriza fijos (9xx) frente a móviles para un recurso.
  const sortedPhones = [...phones].sort((a, b) => Number(b.startsWith('9')) - Number(a.startsWith('9')));

  return { emails: sortedEmails, phones: sortedPhones, contactPageUrl };
}
