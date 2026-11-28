export type Lang = 'ca' | 'es' | 'en';

export const LANGS: Lang[] = ['es', 'ca', 'en'];

export type ServiceCategory =
  | 'dormir'
  | 'descansar'
  | 'alimentacion'
  | 'higiene'
  | 'consigna'
  | 'asesoramiento'
  | 'insercion_laboral'
  | 'drogodependencias'
  | 'atencion_sanitaria'
  | 'otros';

export type SocialServicesBlock = 'SIS' | 'SAIER' | 'CUESB' | 'none';
export type CenterStatus = 'active' | 'inactive' | 'draft_only';
export type ServiceStatus = 'active' | 'inactive';
export type AccessType = 'direct_access' | 'referral_required';

export type WomenPolicy = 'women_only' | 'separate_space_or_hours' | 'none';
export type PetPolicy =
  | 'allowed_inside'
  | 'wait_outside'
  | 'takeaway_only'
  | 'restricted'
  | 'not_allowed';

export type AppointmentPolicy =
  | 'none'
  | 'in_person_educator'
  | 'in_person_other_day'
  | 'phone_or_web'
  | 'depends_on_urgency';

export const SERVICE_CATEGORIES: ServiceCategory[] = [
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
];
