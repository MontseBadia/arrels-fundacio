import { z } from 'zod';

export const barcelonaDistrictSchema = z.enum([
  'ciutat-vella',
  'eixample',
  'sants-montjuic',
  'les-corts',
  'sarria-sant-gervasi',
  'gracia',
  'horta-guinardo',
  'nou-barris',
  'sant-andreu',
  'sant-marti',
]);

export const serviceCategorySchema = z.enum([
  'dormir',
  'descansar',
  'alimentacion',
  'higiene',
  'consigna',
  'asesoramiento',
  'insercion_laboral',
  'drogodependencias',
  'atencion_sanitaria',
  'otros',
]);

export const socialServicesBlockSchema = z.enum(['SIS', 'SAIER', 'CUESB', 'none']);
export const centerStatusSchema = z.enum(['active', 'inactive', 'draft_only']);
export const serviceStatusSchema = z.enum(['active', 'inactive']);
export const accessTypeSchema = z.enum(['direct_access', 'referral_required']);
export const womenPolicySchema = z.enum(['women_only', 'separate_space_or_hours', 'none']);
export const petPolicySchema = z.enum([
  'allowed_inside',
  'wait_outside',
  'takeaway_only',
  'restricted',
  'not_allowed',
]);
export const appointmentPolicySchema = z.enum([
  'none',
  'in_person_educator',
  'in_person_other_day',
  'phone_or_web',
  'depends_on_urgency',
]);
export const dayOfWeekSchema = z.enum(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']);

const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

export const scheduleSlotSchema = z.object({
  day: dayOfWeekSchema,
  open: z.string().regex(timeRegex, 'Formato HH:MM inválido'),
  close: z.string().regex(timeRegex, 'Formato HH:MM inválido'),
});

export const scheduleSchema = z.object({
  is24h: z.boolean().default(false),
  slots: z.array(scheduleSlotSchema).default([]),
  exceptionsNote: z.string().optional(),
  rawScheduleText: z.string().optional(),
  needsScheduleReview: z.boolean().optional(),
});

export const serviceLocationSchema = z.object({
  label: z.string().optional(),
  address: z.string().min(1),
  latitude: z.number().nullable().optional(),
  longitude: z.number().nullable().optional(),
  district: barcelonaDistrictSchema.optional(),
  publicTransport: z.string().optional(),
  googleMapsUrl: z.string().optional(),
  schedule: scheduleSchema.optional(),
  notes: z.string().optional(),
});

export const serviceSchema = z.object({
  id: z.string().min(1),
  category: serviceCategorySchema,
  name: z.string().optional(),
  subServices: z.array(z.string()).default([]),
  accessType: accessTypeSchema.default('direct_access'),
  status: serviceStatusSchema.default('active'),
  schedule: scheduleSchema.default({ is24h: false, slots: [] }),
  appointmentPolicy: appointmentPolicySchema.default('none'),
  appointmentNotes: z.string().optional(),
  waitingList: z.boolean().nullable().optional(),
  healthCardRequired: z.boolean().nullable().optional(),
  documentationNotes: z.string().optional(),
  womenPolicy: womenPolicySchema.default('none'),
  womenSchedule: scheduleSchema.optional(),
  womenNotes: z.string().optional(),
  petPolicy: petPolicySchema.default('not_allowed'),
  petSchedule: scheduleSchema.optional(),
  petNotes: z.string().optional(),
  locations: z.array(serviceLocationSchema).optional(),
  publicNotes: z.string().optional(),
});

export const centerSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1, 'El nombre del recurso es obligatorio'),
  address: z.string().min(1, 'La dirección es obligatoria'),
  postalCode: z.string().optional(),
  city: z.string().default('Barcelona'),
  latitude: z.number().nullable().default(null),
  longitude: z.number().nullable().default(null),
  district: barcelonaDistrictSchema,
  publicTransport: z.string().optional(),
  googleMapsUrl: z.string().optional(),
  publicPhone: z.string().optional(),
  publicEmail: z.string().optional(),
  publicWebsite: z.string().optional(),
  socialServicesBlock: socialServicesBlockSchema.default('none'),
  status: centerStatusSchema.default('active'),
  lastReviewedAt: z.string().nullable().optional(),
  services: z.array(serviceSchema).default([]),
});

export const centerInternalDataSchema = z.object({
  callerName: z.string().optional(),
  contactName: z.string().optional(),
  contactEmail: z.string().optional(),
  contactPhone: z.string().optional(),
  internalNotes: z.string().optional(),
  sourceSubmissionId: z.string().optional(),
});

export const revisionPayloadSchema = z.object({
  center: centerSchema,
  internal: centerInternalDataSchema.optional(),
});
