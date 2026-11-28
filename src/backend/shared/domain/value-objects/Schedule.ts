import type { Lang } from './Policies';

export type DayOfWeek = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

export interface ScheduleSlot {
  day: DayOfWeek;
  open: string; // HH:MM
  close: string; // HH:MM
}

export interface Schedule {
  is24h: boolean;
  slots: ScheduleSlot[];
  exceptionsNote?: string;
  rawScheduleText?: string;
  needsScheduleReview?: boolean;
}

const DAY_ORDER: DayOfWeek[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

const DAY_LABELS: Record<Lang, Record<DayOfWeek, string>> = {
  es: { mon: 'Lun', tue: 'Mar', wed: 'Mié', thu: 'Jue', fri: 'Vie', sat: 'Sáb', sun: 'Dom' },
  ca: { mon: 'Dl', tue: 'Dt', wed: 'Dc', thu: 'Dj', fri: 'Dv', sat: 'Ds', sun: 'Dg' },
  en: { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' },
};

const SCHEDULE_COPY: Record<Lang, { unspecified: string; everyDay: string; ask: string }> = {
  es: { unspecified: 'Horario no especificado', everyDay: 'Todos los días', ask: 'Consultar horario' },
  ca: { unspecified: 'Horari no especificat', everyDay: 'Tots els dies', ask: 'Consultar horari' },
  en: { unspecified: 'Opening times not given', everyDay: 'Every day', ask: 'Ask for opening times' },
};

const WEEKDAY_MAP: Record<string, DayOfWeek> = {
  Mon: 'mon',
  Tue: 'tue',
  Wed: 'wed',
  Thu: 'thu',
  Fri: 'fri',
  Sat: 'sat',
  Sun: 'sun',
};

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function getMadridParts(date: Date): { day: DayOfWeek; minutes: number } {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Madrid',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = formatter.formatToParts(date);
  const weekday = parts.find((p) => p.type === 'weekday')?.value ?? 'Mon';
  const hourRaw = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
  const hour = hourRaw === 24 ? 0 : hourRaw;
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  return {
    day: WEEKDAY_MAP[weekday] ?? 'mon',
    minutes: hour * 60 + minute,
  };
}

function previousDay(day: DayOfWeek): DayOfWeek {
  const idx = DAY_ORDER.indexOf(day);
  return DAY_ORDER[(idx + 6) % 7];
}

export function isServiceOpenAt(schedule: Schedule | undefined, date: Date = new Date()): boolean | null {
  if (!schedule) return null;
  if (schedule.is24h) return true;
  if (!schedule.slots || schedule.slots.length === 0) return null;

  const { day, minutes } = getMadridParts(date);
  const prev = previousDay(day);

  for (const slot of schedule.slots) {
    const openMin = toMinutes(slot.open);
    const closeMin = toMinutes(slot.close);

    if (openMin === closeMin) {
      if (slot.day === day) return true;
      continue;
    }

    if (closeMin > openMin) {
      if (slot.day === day && minutes >= openMin && minutes < closeMin) return true;
    } else {
      if (slot.day === day && minutes >= openMin) return true;
      if (slot.day === prev && minutes < closeMin) return true;
    }
  }

  return false;
}

export function formatSchedule(schedule: Schedule | undefined, lang: Lang = 'es'): string {
  const copy = SCHEDULE_COPY[lang] ?? SCHEDULE_COPY.es;
  if (!schedule) return copy.unspecified;
  if (schedule.is24h) return '24h';

  if (schedule.slots && schedule.slots.length > 0) {
    const byRange = new Map<string, DayOfWeek[]>();
    for (const slot of schedule.slots) {
      const key = `${slot.open}-${slot.close}`;
      const list = byRange.get(key) ?? [];
      if (!list.includes(slot.day)) list.push(slot.day);
      byRange.set(key, list);
    }

    const parts: string[] = [];
    for (const [range, days] of byRange.entries()) {
      const sorted = [...days].sort((a, b) => DAY_ORDER.indexOf(a) - DAY_ORDER.indexOf(b));
      const labels = sorted.map((d) => DAY_LABELS[lang][d]);
      const dayText =
        sorted.length === 7
          ? copy.everyDay
          : sorted.length === 5 && sorted[0] === 'mon' && sorted[4] === 'fri'
            ? `${DAY_LABELS[lang].mon}–${DAY_LABELS[lang].fri}`
            : labels.join(', ');
      parts.push(`${dayText}: ${range}`);
    }

    const formatted = parts.join(' · ');
    return schedule.exceptionsNote ? `${formatted} (${schedule.exceptionsNote})` : formatted;
  }

  return (
    schedule.rawScheduleText ||
    schedule.exceptionsNote ||
    copy.ask
  );
}

function padTime(h: number, m = 0): string {
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function parseTimeToken(raw: string): string | null {
  const cleaned = raw.trim().toLowerCase().replace(',', ':').replace('.', ':');
  const m = cleaned.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm|h)?$/i);
  if (!m) return null;
  let hour = Number(m[1]);
  const min = m[2] ? Number(m[2]) : 0;
  const mer = (m[3] || '').toLowerCase();
  if (mer === 'pm' && hour < 12) hour += 12;
  if (mer === 'am' && hour === 12) hour = 0;
  if (hour === 24 && min === 0) return '23:59';
  if (hour < 0 || hour > 23 || min < 0 || min > 59) return null;
  return padTime(hour, min);
}

export function parseFreeTextSchedule(rawText?: string): Schedule {
  const raw = (rawText ?? '').trim();
  if (!raw) {
    return { is24h: false, slots: [], needsScheduleReview: false };
  }

  const lower = raw.toLowerCase();
  if (/\b24\s*h\b|\b0\s*a\s*24\s*h\b|24\s*horas|24\s*hores/.test(lower)) {
    return { is24h: true, slots: [], rawScheduleText: raw, needsScheduleReview: false };
  }

  let days: DayOfWeek[] = [];
  if (/tots els dies|todos los d[ií]as|cada d[ií]a|dilluns a diumenge|lunes a domingo|365/.test(lower)) {
    days = [...DAY_ORDER];
  } else if (/dilluns a divendres|lunes a viernes/.test(lower)) {
    days = ['mon', 'tue', 'wed', 'thu', 'fri'];
  } else if (/dilluns a dijous|lunes a jueves/.test(lower)) {
    days = ['mon', 'tue', 'wed', 'thu'];
  } else if (/dilluns a dissabte|lunes a s[aá]bado/.test(lower)) {
    days = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  } else if (/cap de setmana|caps de setmana|fin de semana/.test(lower)) {
    days = ['sat', 'sun'];
  } else {
    const dayMatches: Array<[RegExp, DayOfWeek]> = [
      [/dilluns|lunes/, 'mon'],
      [/dimarts|martes/, 'tue'],
      [/dimecres|mi[eé]rcoles/, 'wed'],
      [/dijous|jueves/, 'thu'],
      [/divendres|viernes/, 'fri'],
      [/dissabte|s[aá]bado/, 'sat'],
      [/diumenge|domingo/, 'sun'],
    ];
    for (const [rx, d] of dayMatches) {
      if (rx.test(lower)) days.push(d);
    }
  }

  const rangeRegex =
    /(\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)?)\s*(?:a|-|fins\s+a|hasta)\s*(\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm|h)?)/gi;
  const ranges: Array<{ open: string; close: string }> = [];
  let match: RegExpExecArray | null;
  while ((match = rangeRegex.exec(lower)) !== null) {
    const open = parseTimeToken(match[1]);
    const close = parseTimeToken(match[2]);
    if (open && close) ranges.push({ open, close });
  }

  if (days.length > 0 && ranges.length > 0 && ranges.length <= 2) {
    const slots: ScheduleSlot[] = [];
    for (const day of days) {
      for (const r of ranges) {
        slots.push({ day, open: r.open, close: r.close });
      }
    }
    return {
      is24h: false,
      slots,
      rawScheduleText: raw,
      needsScheduleReview: raw.length > 90,
    };
  }

  return {
    is24h: false,
    slots: [],
    exceptionsNote: raw,
    rawScheduleText: raw,
    needsScheduleReview: true,
  };
}
