import type { Lang } from '@/backend/shared/domain/value-objects/Policies';
import type { DayOfWeek, Schedule } from '@/backend/shared/domain/value-objects/Schedule';

/**
 * Estado de apertura "¿puedo ir ahora?" calculado sobre uno o varios horarios
 * (p. ej. todos los servicios de un centro), en hora de Europe/Madrid.
 *
 * Reglas (coherentes con isServiceOpenAt):
 * - `is24h` → abierto siempre.
 * - slot con open === close → abierto todo ese día.
 * - slot con close < open → nocturno: continúa hasta `close` del día siguiente.
 * - horarios sin slots (texto libre) no cuentan; si ninguno tiene slots → 'unknown'.
 */

export const WEEK_DAYS: DayOfWeek[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

const DAY_MIN = 24 * 60;
const WEEK_MIN = 7 * DAY_MIN;

const WEEKDAY_MAP: Record<string, DayOfWeek> = {
  Mon: 'mon',
  Tue: 'tue',
  Wed: 'wed',
  Thu: 'thu',
  Fri: 'fri',
  Sat: 'sat',
  Sun: 'sun',
};

export type OpeningStatus =
  | { kind: 'open24h' }
  /** closesDayOffset: 0 = hoy, 1 = mañana, … */
  | { kind: 'open'; closesAt: string; closesDay: DayOfWeek; closesDayOffset: number }
  /** opensDayOffset: 0 = hoy, 1 = mañana, … */
  | { kind: 'closed'; opensAt: string; opensDay: DayOfWeek; opensDayOffset: number }
  | { kind: 'unknown' };

export function getMadridNow(date: Date): { day: DayOfWeek; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Madrid',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const weekday = parts.find((p) => p.type === 'weekday')?.value ?? 'Mon';
  const hourRaw = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
  const hour = hourRaw === 24 ? 0 : hourRaw;
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  return { day: WEEKDAY_MAP[weekday] ?? 'mon', minutes: hour * 60 + minute };
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

function fromWeekMinutes(weekMin: number): { day: DayOfWeek; time: string } {
  const norm = ((weekMin % WEEK_MIN) + WEEK_MIN) % WEEK_MIN;
  const dayIdx = Math.floor(norm / DAY_MIN);
  const mins = norm % DAY_MIN;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return { day: WEEK_DAYS[dayIdx], time: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}` };
}

type Interval = [number, number];

function scheduleIntervals(schedule: Schedule): Interval[] {
  const out: Interval[] = [];
  for (const slot of schedule.slots ?? []) {
    const dayIdx = WEEK_DAYS.indexOf(slot.day);
    if (dayIdx < 0) continue;
    const base = dayIdx * DAY_MIN;
    const open = toMinutes(slot.open);
    const close = toMinutes(slot.close);
    if (open === close) out.push([base, base + DAY_MIN]);
    else if (close > open) out.push([base + open, base + close]);
    else out.push([base + open, base + DAY_MIN + close]);
  }
  return out;
}

/** True when a schedule carries structured info usable to compute open/closed. */
export function hasStructuredSchedule(schedule: Schedule | undefined): boolean {
  return Boolean(schedule && (schedule.is24h || (schedule.slots && schedule.slots.length > 0)));
}

export function getOpeningStatus(
  schedules: Array<Schedule | undefined> | Schedule | undefined,
  date: Date = new Date()
): OpeningStatus {
  const list = Array.isArray(schedules) ? schedules : [schedules];
  const known = list.filter((s): s is Schedule => hasStructuredSchedule(s));
  if (known.length === 0) return { kind: 'unknown' };
  if (known.some((s) => s.is24h)) return { kind: 'open24h' };

  // Intervalos en minutos de semana, replicados en la semana anterior y siguiente para el wrap.
  const raw: Interval[] = [];
  for (const s of known) {
    for (const [a, b] of scheduleIntervals(s)) {
      raw.push([a - WEEK_MIN, b - WEEK_MIN], [a, b], [a + WEEK_MIN, b + WEEK_MIN]);
    }
  }
  if (raw.length === 0) return { kind: 'unknown' };
  raw.sort((x, y) => x[0] - y[0]);

  const merged: Interval[] = [];
  for (const iv of raw) {
    const last = merged[merged.length - 1];
    if (last && iv[0] <= last[1]) last[1] = Math.max(last[1], iv[1]);
    else merged.push([iv[0], iv[1]]);
  }

  const { day, minutes } = getMadridNow(date);
  const now = WEEK_DAYS.indexOf(day) * DAY_MIN + minutes;
  const todayStart = WEEK_DAYS.indexOf(day) * DAY_MIN;

  const current = merged.find(([a, b]) => a <= now && now < b);
  if (current) {
    if (current[1] - current[0] >= WEEK_MIN) return { kind: 'open24h' };
    const end = fromWeekMinutes(current[1]);
    return {
      kind: 'open',
      closesAt: end.time,
      closesDay: end.day,
      closesDayOffset: Math.floor((current[1] - todayStart) / DAY_MIN),
    };
  }

  const next = merged.find(([a]) => a > now);
  if (!next) return { kind: 'unknown' };
  const start = fromWeekMinutes(next[0]);
  return {
    kind: 'closed',
    opensAt: start.time,
    opensDay: start.day,
    opensDayOffset: Math.floor((next[0] - todayStart) / DAY_MIN),
  };
}

// ---------------------------------------------------------------------------
// Texto legible
// ---------------------------------------------------------------------------

export const DAY_NAMES: Record<Lang, Record<DayOfWeek, string>> = {
  es: {
    mon: 'lunes',
    tue: 'martes',
    wed: 'miércoles',
    thu: 'jueves',
    fri: 'viernes',
    sat: 'sábado',
    sun: 'domingo',
  },
  ca: {
    mon: 'dilluns',
    tue: 'dimarts',
    wed: 'dimecres',
    thu: 'dijous',
    fri: 'divendres',
    sat: 'dissabte',
    sun: 'diumenge',
  },
  en: {
    mon: 'Monday',
    tue: 'Tuesday',
    wed: 'Wednesday',
    thu: 'Thursday',
    fri: 'Friday',
    sat: 'Saturday',
    sun: 'Sunday',
  },
};

/** "09:00" → "9:00" */
export function formatTime(hhmm: string): string {
  const [h, m] = hhmm.split(':');
  return `${Number(h)}:${m ?? '00'}`;
}

function atTime(hhmm: string, lang: Lang): string {
  const hour = Number(hhmm.split(':')[0]);
  const singular = hour === 1;
  if (lang === 'en') return `at ${formatTime(hhmm)}`;
  if (lang === 'ca') return `${singular ? 'a la' : 'a les'} ${formatTime(hhmm)}`;
  return `${singular ? 'a la' : 'a las'} ${formatTime(hhmm)}`;
}

function whenDay(offset: number, day: DayOfWeek, lang: Lang): string {
  if (lang === 'en') {
    if (offset <= 0) return 'today';
    if (offset === 1) return 'tomorrow';
    return `on ${DAY_NAMES.en[day]}`;
  }
  if (offset <= 0) return lang === 'ca' ? 'avui' : 'hoy';
  if (offset === 1) return lang === 'ca' ? 'demà' : 'mañana';
  return lang === 'ca' ? DAY_NAMES.ca[day] : `el ${DAY_NAMES.es[day]}`;
}

export interface OpeningStatusText {
  /** "Abierto ahora" / "Cerrado" / "Horario por confirmar" */
  label: string;
  /** "cierra a las 14:00" / "abre hoy a las 17:00" (vacío si no aplica) */
  detail: string;
}

const STATUS_COPY: Record<
  Lang,
  { open: string; closed: string; unknown: string; open24h: string; closes: string; opens: string }
> = {
  es: {
    open: 'Abierto ahora',
    closed: 'Cerrado',
    unknown: 'Horario por confirmar',
    open24h: 'abierto 24 horas',
    closes: 'cierra',
    opens: 'abre',
  },
  ca: {
    open: 'Obert ara',
    closed: 'Tancat',
    unknown: 'Horari per confirmar',
    open24h: 'obert 24 hores',
    closes: 'tanca',
    opens: 'obre',
  },
  en: {
    open: 'Open now',
    closed: 'Closed',
    unknown: 'Opening times not confirmed',
    open24h: 'open 24 hours',
    closes: 'closes',
    opens: 'opens',
  },
};

export function describeOpeningStatus(status: OpeningStatus, lang: Lang): OpeningStatusText {
  const t = STATUS_COPY[lang] ?? STATUS_COPY.es;
  switch (status.kind) {
    case 'open24h':
      return { label: t.open, detail: t.open24h };
    case 'open': {
      const dayPart = status.closesDayOffset <= 0 ? '' : `${whenDay(status.closesDayOffset, status.closesDay, lang)} `;
      return {
        label: t.open,
        detail: `${t.closes} ${dayPart}${atTime(status.closesAt, lang)}`,
      };
    }
    case 'closed':
      return {
        label: t.closed,
        detail: `${t.opens} ${whenDay(status.opensDayOffset, status.opensDay, lang)} ${atTime(status.opensAt, lang)}`,
      };
    default:
      return { label: t.unknown, detail: '' };
  }
}

/** "Abierto ahora · cierra a las 14:00" */
export function formatOpeningStatus(status: OpeningStatus, lang: Lang): string {
  const { label, detail } = describeOpeningStatus(status, lang);
  return detail ? `${label} · ${detail}` : label;
}

/**
 * Filas por día (lun–dom) para mostrar un horario legible.
 * ranges vacío = cerrado ese día. Un slot de día completo se devuelve como "24 h".
 */
export function scheduleDayRows(
  schedule: Schedule | undefined
): Array<{ day: DayOfWeek; ranges: string[] }> {
  return WEEK_DAYS.map((day) => {
    if (!schedule) return { day, ranges: [] };
    if (schedule.is24h) return { day, ranges: ['24 h'] };
    const ranges = (schedule.slots ?? [])
      .filter((s) => s.day === day)
      .sort((a, b) => toMinutes(a.open) - toMinutes(b.open))
      .map((s) => (s.open === s.close ? '24 h' : `${formatTime(s.open)}–${formatTime(s.close)}`));
    return { day, ranges: Array.from(new Set(ranges)) };
  });
}

/**
 * Distancia legible: "a 650 m" / "a 1,2 km" (es/ca, coma decimal) · "650 m away" / "1.2 km away" (en).
 */
export function formatDistance(meters: number, lang: Lang = 'es'): string {
  if (!Number.isFinite(meters) || meters < 0) return '';
  const wrap = (text: string) => (lang === 'en' ? `${text} away` : `a ${text}`);
  if (meters < 1000) {
    const rounded = meters < 100 ? Math.max(10, Math.round(meters / 10) * 10) : Math.round(meters / 50) * 50;
    if (rounded < 1000) return wrap(`${rounded} m`);
  }
  const km = meters / 1000;
  const fixed = km.toFixed(1).replace(/\.0$/, '');
  const text = km < 10 ? (lang === 'en' ? fixed : fixed.replace('.', ',')) : String(Math.round(km));
  return wrap(`${text} km`);
}
