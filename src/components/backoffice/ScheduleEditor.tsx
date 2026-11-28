'use client';

import React from 'react';
import { Plus, X } from 'lucide-react';
import type {
  DayOfWeek,
  Schedule,
  ScheduleSlot,
} from '@/backend/shared/domain/value-objects/Schedule';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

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
    <div className="rounded-xl border border-arrels-line bg-muted p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-foreground">
          {label}
        </span>
        <Label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-foreground">
          <Checkbox
            checked={Boolean(value.is24h)}
            onCheckedChange={(checked) => onChange({ ...value, is24h: Boolean(checked) })}
          />
          Abierto 24 horas
        </Label>
      </div>

      {!value.is24h && (
        <>
          <div className="mb-2 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-muted-foreground">Atajos rápidos:</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => applyWeekdayPreset('09:00', '14:00', false)}
              className="h-6 px-2 text-[11px] text-primary"
            >
              L–V 09:00–14:00
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => applyWeekdayPreset('09:00', '20:00', true)}
              className="h-6 px-2 text-[11px] text-primary"
            >
              L–D 09:00–20:00
            </Button>
            <Button type="button" size="sm" onClick={addSlot} className="h-6 px-2 text-[11px]">
              <Plus className="h-3 w-3" />
              Añadir franja
            </Button>
          </div>

          {slots.length === 0 ? (
            <p className="mb-2 text-xs italic text-muted-foreground">
              Sin franjas horarias definidas. Añade una franja o marca 24h.
            </p>
          ) : (
            <div className="mb-2 space-y-1.5">
              {slots.map((slot, idx) => (
                <div key={`${slot.day}-${idx}`} className="flex flex-wrap items-center gap-2">
                  <Select
                    value={slot.day}
                    onValueChange={(v) => updateSlot(idx, { day: v as DayOfWeek })}
                  >
                    <SelectTrigger aria-label="Día de la semana" className="h-8 w-24 px-2 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {DAYS.map((d) => (
                        <SelectItem key={d.id} value={d.id}>
                          {d.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Input
                    type="time"
                    aria-label="Hora de apertura"
                    value={slot.open}
                    onChange={(e) => updateSlot(idx, { open: e.target.value })}
                    className="h-8 w-auto px-2 text-xs"
                  />
                  <span className="text-xs text-muted-foreground">a</span>
                  <Input
                    type="time"
                    aria-label="Hora de cierre"
                    value={slot.close}
                    onChange={(e) => updateSlot(idx, { close: e.target.value })}
                    className="h-8 w-auto px-2 text-xs"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => removeSlot(idx)}
                    className="h-7 w-7 text-primary"
                    title="Eliminar franja"
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      <div className="mt-2 space-y-2">
        <div className="space-y-1">
          <Label className="text-[11px] font-medium text-muted-foreground">
            Nota de excepciones / estacionalidad (ej. festivos, agosto)
          </Label>
          <Input
            type="text"
            value={value.exceptionsNote ?? ''}
            onChange={(e) => onChange({ ...value, exceptionsNote: e.target.value || undefined })}
            placeholder="Ej: Cerrado en agosto; festivos de 10:00 a 13:00"
            className="h-8 text-xs"
          />
        </div>

        {value.rawScheduleText && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900">
            <span className="font-semibold">Texto original importado:</span> {value.rawScheduleText}
          </div>
        )}

        {showInternalReviewFlag && (
          <Label className="inline-flex cursor-pointer items-center gap-2 text-xs text-arrels-warning">
            <Checkbox
              checked={Boolean(value.needsScheduleReview)}
              onCheckedChange={(checked) =>
                onChange({ ...value, needsScheduleReview: Boolean(checked) })
              }
            />
            Marcar horario pendiente de revisión manual (needsScheduleReview)
          </Label>
        )}
      </div>
    </div>
  );
}
