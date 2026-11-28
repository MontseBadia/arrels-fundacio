import { describe, expect, it } from 'vitest';
import type { Schedule, ScheduleSlot } from '@/backend/shared/domain/value-objects/Schedule';
import {
  formatDistance,
  formatOpeningStatus,
  getOpeningStatus,
  scheduleDayRows,
} from '@/lib/frontoffice/opening-status';

// Noviembre 2026: Europe/Madrid = UTC+1. 2026-11-30 es lunes.
const madrid = (isoLocal: string) => new Date(`${isoLocal}+01:00`);
const MON_10 = madrid('2026-11-30T10:00:00');

const sched = (slots: ScheduleSlot[], extra: Partial<Schedule> = {}): Schedule => ({
  is24h: false,
  slots,
  ...extra,
});

const weekdays = (open: string, close: string): ScheduleSlot[] =>
  (['mon', 'tue', 'wed', 'thu', 'fri'] as const).map((day) => ({ day, open, close }));

describe('getOpeningStatus', () => {
  it('open now with closing time', () => {
    const s = getOpeningStatus([sched(weekdays('09:00', '14:00'))], MON_10);
    expect(s).toEqual({ kind: 'open', closesAt: '14:00', closesDay: 'mon', closesDayOffset: 0 });
    expect(formatOpeningStatus(s, 'es')).toBe('Abierto ahora · cierra a las 14:00');
    expect(formatOpeningStatus(s, 'ca')).toBe('Obert ara · tanca a les 14:00');
  });

  it('closed, opens later today', () => {
    const s = getOpeningStatus(
      [sched(weekdays('09:00', '14:00')), sched(weekdays('17:00', '20:00'))],
      madrid('2026-11-30T15:30:00')
    );
    expect(formatOpeningStatus(s, 'es')).toBe('Cerrado · abre hoy a las 17:00');
    expect(formatOpeningStatus(s, 'ca')).toBe('Tancat · obre avui a les 17:00');
  });

  it('closed on weekend, opens on monday', () => {
    const s = getOpeningStatus(sched(weekdays('09:00', '14:00')), madrid('2026-11-28T12:00:00'));
    expect(s).toMatchObject({ kind: 'closed', opensDay: 'mon', opensDayOffset: 2 });
    expect(formatOpeningStatus(s, 'es')).toBe('Cerrado · abre el lunes a las 9:00');
    expect(formatOpeningStatus(s, 'ca')).toBe('Tancat · obre dilluns a les 9:00');
  });

  it('closed in the evening, opens tomorrow', () => {
    const s = getOpeningStatus(sched(weekdays('09:00', '14:00')), madrid('2026-11-30T21:00:00'));
    expect(formatOpeningStatus(s, 'es')).toBe('Cerrado · abre mañana a las 9:00');
  });

  it('wraps from sunday to next monday', () => {
    const s = getOpeningStatus(sched([{ day: 'mon', open: '08:00', close: '10:00' }]), madrid('2026-11-29T20:00:00'));
    expect(s).toMatchObject({ kind: 'closed', opensDay: 'mon', opensDayOffset: 1 });
  });

  it('merges overlapping services across the centre', () => {
    const s = getOpeningStatus(
      [sched(weekdays('09:00', '13:00')), sched(weekdays('12:30', '16:00'))],
      MON_10
    );
    expect(s).toMatchObject({ kind: 'open', closesAt: '16:00' });
  });

  it('overnight slot: open after midnight, closes today', () => {
    const s = getOpeningStatus(
      sched([{ day: 'sun', open: '21:00', close: '08:00' }]),
      madrid('2026-11-30T02:00:00')
    );
    expect(s).toEqual({ kind: 'open', closesAt: '08:00', closesDay: 'mon', closesDayOffset: 0 });
  });

  it('overnight slot: open in the evening, closes tomorrow', () => {
    const s = getOpeningStatus(sched([{ day: 'mon', open: '21:00', close: '08:00' }]), madrid('2026-11-30T22:00:00'));
    expect(formatOpeningStatus(s, 'es')).toBe('Abierto ahora · cierra mañana a las 8:00');
  });

  it('24h schedule and all-day slots every day', () => {
    expect(getOpeningStatus(sched([], { is24h: true }), MON_10)).toEqual({ kind: 'open24h' });
    const allDays = (['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const).map((day) => ({
      day,
      open: '00:00',
      close: '00:00',
    }));
    expect(getOpeningStatus(sched(allDays), MON_10)).toEqual({ kind: 'open24h' });
  });

  it('unknown when no structured schedule', () => {
    const s = getOpeningStatus([undefined, sched([], { rawScheduleText: 'Consultar' })], MON_10);
    expect(s).toEqual({ kind: 'unknown' });
    expect(formatOpeningStatus(s, 'es')).toBe('Horario por confirmar');
  });

  it('ignores unstructured schedules when others are known', () => {
    const s = getOpeningStatus([sched([]), sched(weekdays('09:00', '14:00'))], MON_10);
    expect(s.kind).toBe('open');
  });

  it('uses singular "a la 1:00"', () => {
    const s = getOpeningStatus(sched([{ day: 'mon', open: '12:00', close: '13:00' }]), madrid('2026-11-30T12:30:00'));
    expect(formatOpeningStatus(s, 'es')).toBe('Abierto ahora · cierra a las 13:00');
    const s2 = getOpeningStatus(sched([{ day: 'mon', open: '22:00', close: '01:00' }]), madrid('2026-11-30T23:00:00'));
    expect(formatOpeningStatus(s2, 'es')).toBe('Abierto ahora · cierra mañana a la 1:00');
  });
});

describe('English opening status', () => {
  it('open now, closes today', () => {
    const s = getOpeningStatus([sched(weekdays('09:00', '14:00'))], MON_10);
    expect(formatOpeningStatus(s, 'en')).toBe('Open now · closes at 14:00');
  });

  it('closed, opens later today / tomorrow / on a weekday', () => {
    const later = getOpeningStatus(
      [sched(weekdays('09:00', '14:00')), sched(weekdays('17:00', '20:00'))],
      madrid('2026-11-30T15:30:00')
    );
    expect(formatOpeningStatus(later, 'en')).toBe('Closed · opens today at 17:00');
    const tomorrow = getOpeningStatus(sched(weekdays('09:00', '14:00')), madrid('2026-11-30T21:00:00'));
    expect(formatOpeningStatus(tomorrow, 'en')).toBe('Closed · opens tomorrow at 9:00');
    const monday = getOpeningStatus(sched(weekdays('09:00', '14:00')), madrid('2026-11-28T12:00:00'));
    expect(formatOpeningStatus(monday, 'en')).toBe('Closed · opens on Monday at 9:00');
  });

  it('overnight, 24h and unknown', () => {
    const night = getOpeningStatus(sched([{ day: 'mon', open: '22:00', close: '01:00' }]), madrid('2026-11-30T23:00:00'));
    expect(formatOpeningStatus(night, 'en')).toBe('Open now · closes tomorrow at 1:00');
    expect(formatOpeningStatus({ kind: 'open24h' }, 'en')).toBe('Open now · open 24 hours');
    expect(formatOpeningStatus({ kind: 'unknown' }, 'en')).toBe('Opening times not confirmed');
  });
});

describe('scheduleDayRows', () => {
  it('lists each day with sorted ranges', () => {
    const rows = scheduleDayRows(
      sched([
        { day: 'mon', open: '17:00', close: '20:00' },
        { day: 'mon', open: '09:00', close: '14:00' },
      ])
    );
    expect(rows).toHaveLength(7);
    expect(rows[0]).toEqual({ day: 'mon', ranges: ['9:00–14:00', '17:00–20:00'] });
    expect(rows[1]).toEqual({ day: 'tue', ranges: [] });
  });
});

describe('formatDistance', () => {
  it('formats metres and kilometres', () => {
    expect(formatDistance(648)).toBe('a 650 m');
    expect(formatDistance(42)).toBe('a 40 m');
    expect(formatDistance(1234)).toBe('a 1,2 km');
    expect(formatDistance(990)).toBe('a 1 km');
    expect(formatDistance(15400)).toBe('a 15 km');
  });

  it('formats in English', () => {
    expect(formatDistance(648, 'en')).toBe('650 m away');
    expect(formatDistance(1234, 'en')).toBe('1.2 km away');
    expect(formatDistance(990, 'en')).toBe('1 km away');
    expect(formatDistance(15400, 'en')).toBe('15 km away');
  });
});
