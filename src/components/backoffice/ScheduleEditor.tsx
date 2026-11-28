'use client';

import React from 'react';
import type { DayOfWeek, Schedule, ScheduleSlot } from '@/backend/shared/domain/value-objects/Schedule';

const DAYS: Array<{ id: DayOfWeek; label: string }> = [
  { id: 'mon', label: 'Lun' },
  { id: 'tue', label: 'Mar' },
  { id: 'wed', label: 'Mié' },
  { id: 'thu', label: 'Jue' },
  { id: 'fri', label: 'Vie' },
  { id: 'sat', label: 'Sáb' },
  { id: 'sun', label: 'Dom' },
];

interface ScheduleEditorProps {
  value: Schedule;
  onChange: (next: Schedule) => void;
  showInternalReviewFlag?: boolean;
  label?: string;
}

export function ScheduleEditor({
  value,
  onChange,
  showInternalReviewFlag = true,
  label = 'Horario estructurado',
}: ScheduleEditorProps) {
  const slots = value.slots ?? [];

  function updateSlot(index: number, patch: Partial<ScheduleSlot>) {
    const nextSlots = slots.map((slot, i) => (i === index ? { ...slot, ...patch } : slot));
    onChange({ ...value, slots: nextSlots });
  }

  function addSlot() {
    onChange({
      ...value,
      is24h: false,
      slots: [...slots, { day: 'mon', open: '09:00', close: '14:00' }],
    });
  }

  function removeSlot(index: number) {
    onChange({
      ...value,
      slots: slots.filter((_, i) => i !== index),
    });
  }

  function applyWeekdayPreset(open: string, close: string, includeWeekend: boolean) {
    const targetDays: DayOfWeek[] = includeWeekend
      ? ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
      : ['mon', 'tue', 'wed', 'thu', 'fri'];
    onChange({
      ...value,
      is24h: false,
      slots: targetDays.map((day) => ({ day, open, close })),
    });
  }

  return (
    <div className="rounded-lg border border-arrels-line bg-arrels-surface p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-arrels-ink">
          {label}
        </span>
        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-arrels-ink">
          <input
            type="checkbox"
            checked={Boolean(value.is24h)}
            onChange={(e) => onChange({ ...value, is24h: e.target.checked })}
            className="h-4 w-4 rounded border-arrels-border text-arrels-primary focus:ring-arrels-primary"
          />
          Abierto 24 horas
        </label>
      </div>

      {!value.is24h && (
        <>
          <div className="mb-2 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-arrels-muted">Atajos rápidos:</span>
            <button
              type="button"
              onClick={() => applyWeekdayPreset('09:00', '14:00', false)}
              className="rounded border border-arrels-border bg-white px-2 py-0.5 text-[11px] text-arrels-primary hover:bg-arrels-soft"
            >
              L–V 09:00–14:00
            </button>
            <button
              type="button"
              onClick={() => applyWeekdayPreset('09:00', '20:00', true)}
              className="rounded border border-arrels-border bg-white px-2 py-0.5 text-[11px] text-arrels-primary hover:bg-arrels-soft"
            >
              L–D 09:00–20:00
            </button>
            <button
              type="button"
              onClick={addSlot}
              className="rounded bg-arrels-primary px-2 py-0.5 text-[11px] font-medium text-white hover:bg-arrels-hover"
            >
              + Añadir franja
            </button>
          </div>

          {slots.length === 0 ? (
            <p className="mb-2 text-xs italic text-arrels-muted">
              Sin franjas horarias definidas. Añade una franja o marca 24h.
            </p>
          ) : (
            <div className="mb-2 space-y-1.5">
              {slots.map((slot, idx) => (
                <div key={`${slot.day}-${idx}`} className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Día de la semana"
                    value={slot.day}
                    onChange={(e) => updateSlot(idx, { day: e.target.value as DayOfWeek })}
                    className="rounded border border-arrels-line bg-white px-2 py-1 text-xs text-arrels-ink"
                  >
                    {DAYS.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="time"
                    aria-label="Hora de apertura"
                    value={slot.open}
                    onChange={(e) => updateSlot(idx, { open: e.target.value })}
                    className="rounded border border-arrels-line bg-white px-2 py-1 text-xs text-arrels-ink"
                  />
                  <span className="text-xs text-arrels-muted">a</span>
                  <input
                    type="time"
                    aria-label="Hora de cierre"
                    value={slot.close}
                    onChange={(e) => updateSlot(idx, { close: e.target.value })}
                    className="rounded border border-arrels-line bg-white px-2 py-1 text-xs text-arrels-ink"
                  />
                  <button
                    type="button"
                    onClick={() => removeSlot(idx)}
                    className="rounded px-1.5 py-0.5 text-xs text-arrels-primary hover:bg-arrels-soft"
                    title="Eliminar franja"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      <div className="mt-2 space-y-2">
        <div>
          <label className="mb-0.5 block text-[11px] font-medium text-arrels-muted">
            Nota de excepciones / estacionalidad (ej. festivos, agosto)
          </label>
          <input
            type="text"
            value={value.exceptionsNote ?? ''}
            onChange={(e) =>
              onChange({ ...value, exceptionsNote: e.target.value || undefined })
            }
            placeholder="Ej: Cerrado en agosto; festivos de 10:00 a 13:00"
            className="w-full rounded border border-arrels-line bg-white px-2.5 py-1.5 text-xs text-arrels-ink"
          />
        </div>

        {value.rawScheduleText && (
          <div className="rounded border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900">
            <span className="font-semibold">Texto original importado:</span> {value.rawScheduleText}
          </div>
        )}

        {showInternalReviewFlag && (
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-arrels-warning">
            <input
              type="checkbox"
              checked={Boolean(value.needsScheduleReview)}
              onChange={(e) =>
                onChange({ ...value, needsScheduleReview: e.target.checked })
              }
              className="h-4 w-4 rounded border-arrels-border text-arrels-warning"
            />
            Marcar horario pendiente de revisión manual (needsScheduleReview)
          </label>
        )}
      </div>
    </div>
  );
}
