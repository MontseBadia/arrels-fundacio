import type { DayOfWeek, Schedule } from '@/backend/shared/domain/value-objects/Schedule';
import type { PdfCopy } from './pdf-copy';

/**
 * Caracteres fuera de Latin-1 que sí existen en la codificación WinAnsi de las fuentes estándar
 * de PDF (Helvetica). Todo lo demás se sustituye o se elimina para no imprimir basura.
 */
const WIN_ANSI_EXTRAS = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ');

const REPLACEMENTS: Record<string, string> = {
  ˈ: '’',
  ʼ: '’',
  ʻ: '‘',
  '′': '’',
  '″': '”',
  '‐': '-',
  '‑': '-',
  '‒': '–',
  '−': '-',
  ' ': ' ',
  ' ': ' ',
  ' ': ' ',
  '​': '',
  '•': '·',
  '→': '>',
  '≥': '>=',
  '≤': '<=',
};

/** Normaliza espacios y deja solo glifos imprimibles con Helvetica estándar. */
export function pdfSafe(value: string | null | undefined): string {
  if (!value) return '';
  let out = '';
  for (const ch of value.normalize('NFC')) {
    if (ch in REPLACEMENTS) {
      out += REPLACEMENTS[ch];
      continue;
    }
    const code = ch.codePointAt(0) ?? 0;
    if (code === 0x0a || code === 0x0d || code === 0x09) {
      out += ' ';
    } else if ((code >= 0x20 && code < 0x7f) || (code >= 0xa0 && code <= 0xff)) {
      out += ch;
    } else if (WIN_ANSI_EXTRAS.has(ch)) {
      out += ch;
    }
  }
  return out.replace(/\s+/g, ' ').trim();
}

/** Recorta en un límite de palabra añadiendo puntos suspensivos. */
export function clip(value: string, max: number): string {
  if (value.length <= max) return value;
  const cut = value.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).replace(/[\s.,;:·-]+$/, '')}…`;
}

const DAY_ORDER: DayOfWeek[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

function formatRange(open: string, close: string): string {
  return `${open}–${close}`;
}

function formatDayRun(days: DayOfWeek[], copy: PdfCopy): string {
  if (days.length === 7) return copy.allDays;
  const idx = days.map((d) => DAY_ORDER.indexOf(d)).sort((a, b) => a - b);
  const runs: number[][] = [];
  for (const i of idx) {
    const last = runs[runs.length - 1];
    if (last && last[last.length - 1] === i - 1) last.push(i);
    else runs.push([i]);
  }
  return runs
    .map((run) => {
      const first = copy.days[DAY_ORDER[run[0]]];
      if (run.length === 1) return first;
      const lastLabel = copy.days[DAY_ORDER[run[run.length - 1]]];
      return run.length === 2 ? `${first}, ${lastLabel}` : `${first}–${lastLabel}`;
    })
    .join(', ');
}

/**
 * Horario compacto para papel: agrupa días con las mismas franjas
 * ("Lun–Vie 10:00–13:30 y 15:00–19:00 · Sáb 10:00–13:00").
 */
export function formatCompactSchedule(
  schedule: Schedule | undefined,
  copy: PdfCopy,
  maxFreeText = 120,
): string {
  if (!schedule) return copy.askSchedule;
  if (schedule.is24h) return copy.hours24;

  const slots = schedule.slots ?? [];
  if (slots.length > 0) {
    const perDay = new Map<DayOfWeek, Array<{ open: number; close: number; text: string }>>();
    for (const slot of slots) {
      const list = perDay.get(slot.day) ?? [];
      const open = toMinutes(slot.open);
      const close = toMinutes(slot.close);
      if (!list.some((r) => r.open === open && r.close === close)) {
        list.push({ open, close, text: formatRange(slot.open, slot.close) });
      }
      perDay.set(slot.day, list);
    }

    const byRanges = new Map<string, DayOfWeek[]>();
    for (const day of DAY_ORDER) {
      const ranges = perDay.get(day);
      if (!ranges || ranges.length === 0) continue;
      // Quita franjas contenidas en otra (datos importados duplicados: 8–19 y 8–16)
      const kept = ranges.filter(
        (r) =>
          !ranges.some(
            (o) =>
              o !== r && o.open <= r.open && o.close >= r.close && (o.open !== r.open || o.close !== r.close),
          ),
      );
      kept.sort((a, b) => a.open - b.open);
      const key = kept.map((r) => r.text).join(` ${copy.and} `);
      const days = byRanges.get(key) ?? [];
      days.push(day);
      byRanges.set(key, days);
    }

    const parts = [...byRanges.entries()].map(([ranges, days]) => `${formatDayRun(days, copy)} ${ranges}`);
    const base = parts.join(' · ');
    const note = pdfSafe(schedule.exceptionsNote);
    return note ? `${base} (${clip(note, 60)})` : base;
  }

  const free = pdfSafe(schedule.rawScheduleText || schedule.exceptionsNote);
  return free ? clip(free, maxFreeText) : copy.askSchedule;
}

/** Teléfono legible: 934412990 -> 934 412 990. */
export function formatPhone(raw: string | undefined | null): string {
  const clean = pdfSafe(raw);
  if (!clean) return '';
  const digits = clean.replace(/[^\d+]/g, '');
  if (/^\d{9}$/.test(digits)) {
    return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
  }
  return clean;
}

export function formatDate(date: Date, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    timeZone: 'Europe/Madrid',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

/** Dominio legible de una URL para imprimir junto al QR. */
export function prettyUrl(url: string): string {
  return url
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/\/$/, '');
}
