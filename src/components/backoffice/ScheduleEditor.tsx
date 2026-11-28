'use client';

import React from 'react';
import { FileWarning, Plus, Trash2 } from 'lucide-react';
import type {
  DayOfWeek,
  Schedule,
  ScheduleSlot,
} from '@/backend/shared/domain/value-objects/Schedule';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';

const DAYS: Array<{ id: DayOfWeek; label: string }> = [
  { id: 'mon', label: 'Lunes' },
  { id: 'tue', label: 'Martes' },
  { id: 'wed', label: 'Miércoles' },
  { id: 'thu', label: 'Jueves' },
  { id: 'fri', label: 'Viernes' },
  { id: 'sat', label: 'Sábado' },
  { id: 'sun', label: 'Domingo' },
];

const WEEKDAYS: DayOfWeek[] = ['mon', 'tue', 'wed', 'thu', 'fri'];
const ALL_DAYS: DayOfWeek[] = [...WEEKDAYS, 'sat', 'sun'];

const PRESETS: Array<{ label: string; days: DayOfWeek[]; open: string; close: string }> = [
  { label: 'L–V mañanas', days: WEEKDAYS, open: '09:00', close: '14:00' },
  { label: 'L–V 9–18 h', days: WEEKDAYS, open: '09:00', close: '18:00' },
  { label: 'Todos los días 9–20 h', days: ALL_DAYS, open: '09:00', close: '20:00' },
];

interface ScheduleEditorProps {
  value: Schedule;
  onChange: (next: Schedule) => void;
  showInternalReviewFlag?: boolean;
  /** Prefijo para ids únicos cuando hay varios editores en pantalla. */
  idPrefix?: string;
}

export function ScheduleEditor({
  value,
  onChange,
  showInternalReviewFlag = true,
  idPrefix = 'schedule',
}: ScheduleEditorProps) {
  const slots = value.slots ?? [];

  function updateSlot(index: number, patch: Partial<ScheduleSlot>) {
    onChange({ ...value, slots: slots.map((slot, i) => (i === index ? { ...slot, ...patch } : slot)) });
  }

  function addSlot() {
    const last = slots[slots.length - 1];
    const nextDay = last ? ALL_DAYS[(ALL_DAYS.indexOf(last.day) + 1) % 7] : 'mon';
    onChange({
      ...value,
      is24h: false,
      slots: [...slots, { day: nextDay, open: last?.open ?? '09:00', close: last?.close ?? '14:00' }],
    });
  }

  function removeSlot(index: number) {
    onChange({ ...value, slots: slots.filter((_, i) => i !== index) });
  }

  function applyPreset(preset: (typeof PRESETS)[number]) {
    onChange({
      ...value,
      is24h: false,
      slots: preset.days.map((day) => ({ day, open: preset.open, close: preset.close })),
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 rounded-md border border-border bg-background px-3 py-2.5">
        <Label htmlFor={`${idPrefix}-24h`} className="cursor-pointer">
          Abierto las 24 horas
        </Label>
        <Switch
          id={`${idPrefix}-24h`}
          checked={Boolean(value.is24h)}
          onCheckedChange={(checked) => onChange({ ...value, is24h: checked })}
        />
      </div>

      {!value.is24h && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted-foreground">Rellenar rápido:</span>
            {PRESETS.map((p) => (
              <Button key={p.label} type="button" variant="outline" size="sm" onClick={() => applyPreset(p)}>
                {p.label}
              </Button>
            ))}
          </div>

          {slots.length === 0 ? (
            <p className="rounded-md border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">
              Sin franjas horarias. Usa un atajo o añade una franja.
            </p>
          ) : (
            <ul className="space-y-2">
              {slots.map((slot, idx) => (
                <li key={idx} className="flex flex-wrap items-center gap-2">
                  <Select value={slot.day} onValueChange={(v) => updateSlot(idx, { day: v as DayOfWeek })}>
                    <SelectTrigger aria-label="Día" className="w-36">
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
                    aria-label="Abre"
                    value={slot.open}
                    onChange={(e) => updateSlot(idx, { open: e.target.value })}
                    className="w-28"
                  />
                  <span className="text-xs text-muted-foreground">a</span>
                  <Input
                    type="time"
                    aria-label="Cierra"
                    value={slot.close}
                    onChange={(e) => updateSlot(idx, { close: e.target.value })}
                    className="w-28"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => removeSlot(idx)}
                    aria-label="Quitar franja"
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </li>
              ))}
            </ul>
          )}

          <Button type="button" variant="secondary" size="sm" onClick={addSlot}>
            <Plus className="h-3.5 w-3.5" />
            Añadir franja
          </Button>
        </div>
      )}

      <div className="space-y-1.5">
        <Label htmlFor={`${idPrefix}-exceptions`}>Excepciones y temporada</Label>
        <Input
          id={`${idPrefix}-exceptions`}
          value={value.exceptionsNote ?? ''}
          onChange={(e) => onChange({ ...value, exceptionsNote: e.target.value || undefined })}
          placeholder="Ej: Cerrado en agosto; festivos de 10:00 a 13:00"
        />
      </div>

      {value.rawScheduleText && (
        <Alert variant="warning">
          <FileWarning className="h-4 w-4" />
          <AlertTitle>Horario original importado</AlertTitle>
          <AlertDescription className="text-xs">{value.rawScheduleText}</AlertDescription>
        </Alert>
      )}

      {showInternalReviewFlag && (
        <div className="flex items-center justify-between gap-3 rounded-md border border-dashed border-arrels-warning/50 px-3 py-2.5">
          <div>
            <Label htmlFor={`${idPrefix}-needs-review`} className="cursor-pointer">
              Horario pendiente de confirmar
            </Label>
            <p className="text-xs text-muted-foreground">Márcalo si el horario no está claro y hay que volver a llamar.</p>
          </div>
          <Switch
            id={`${idPrefix}-needs-review`}
            checked={Boolean(value.needsScheduleReview)}
            onCheckedChange={(checked) => onChange({ ...value, needsScheduleReview: checked })}
          />
        </div>
      )}
    </div>
  );
}
