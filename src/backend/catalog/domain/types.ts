import type { BarcelonaDistrictId } from '@/backend/shared/domain/value-objects/District';
import type {
  AccessType,
  AppointmentPolicy,
  CenterStatus,
  PetPolicy,
  ServiceCategory,
  ServiceStatus,
  SocialServicesBlock,
  WomenPolicy,
} from '@/backend/shared/domain/value-objects/Policies';
import type { Schedule } from '@/backend/shared/domain/value-objects/Schedule';

export type {
  AccessType,
  AppointmentPolicy,
  CenterStatus,
  Lang,
  PetPolicy,
  ServiceCategory,
  ServiceStatus,
  SocialServicesBlock,
  WomenPolicy,
} from '@/backend/shared/domain/value-objects/Policies';
export type { BarcelonaDistrictId } from '@/backend/shared/domain/value-objects/District';
export type { DayOfWeek, Schedule, ScheduleSlot } from '@/backend/shared/domain/value-objects/Schedule';

export interface ServiceLocation {
  label?: string;
  address: string;
  latitude?: number | null;
  longitude?: number | null;
  district?: BarcelonaDistrictId;
  publicTransport?: string;
  googleMapsUrl?: string;
  schedule?: Schedule;
  notes?: string;
}

export interface Service {
  id: string;
  category: ServiceCategory;
  name?: string;
  subServices: string[];
  accessType: AccessType;
  status: ServiceStatus;
  schedule: Schedule;
  appointmentPolicy: AppointmentPolicy;
  appointmentNotes?: string;
  waitingList?: boolean | null;
  healthCardRequired?: boolean | null;
  documentationNotes?: string;
  womenPolicy: WomenPolicy;
  womenSchedule?: Schedule;
  womenNotes?: string;
  petPolicy: PetPolicy;
  petSchedule?: Schedule;
  petNotes?: string;
  locations?: ServiceLocation[];
  publicNotes?: string;
}

export interface Center {
  id: string;
  name: string;
  address: string;
  postalCode?: string;
  city: string;
  latitude: number | null;
  longitude: number | null;
  district: BarcelonaDistrictId;
  publicTransport?: string;
  googleMapsUrl?: string;
  publicPhone?: string;
  publicEmail?: string;
  publicWebsite?: string;
  socialServicesBlock: SocialServicesBlock;
  status: CenterStatus;
  lastReviewedAt?: string | null;
  services: Service[];
}

export interface CenterInternalData {
  callerName?: string;
  contactName?: string;
  contactEmail?: string;
  contactPhone?: string;
  internalNotes?: string;
  sourceSubmissionId?: string;
}

export interface CenterRecord {
  id: string;
  status: CenterStatus;
  district: BarcelonaDistrictId;
  socialServicesBlock: SocialServicesBlock;
  published: Center | null;
  internal: CenterInternalData;
  externalEditToken: string | null;
  lastReviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PublicService {
  id: string;
  category: ServiceCategory;
  name?: string;
  subServices: string[];
  schedule: Schedule;
  appointmentPolicy: AppointmentPolicy;
  appointmentNotes?: string;
  waitingList?: boolean | null;
  healthCardRequired?: boolean | null;
  documentationNotes?: string;
  womenPolicy: WomenPolicy;
  womenSchedule?: Schedule;
  womenNotes?: string;
  petPolicy: PetPolicy;
  petSchedule?: Schedule;
  petNotes?: string;
  locations?: ServiceLocation[];
  publicNotes?: string;
}

export interface PublicCenter {
  id: string;
  name: string;
  address: string;
  postalCode?: string;
  city: string;
  latitude: number | null;
  longitude: number | null;
  district: BarcelonaDistrictId;
  publicTransport?: string;
  googleMapsUrl?: string;
  publicPhone?: string;
  publicEmail?: string;
  publicWebsite?: string;
  socialServicesBlock: SocialServicesBlock;
  lastReviewedAt?: string | null;
  services: PublicService[];
}

export interface PublicCatalog {
  version: string;
  generatedAt: string;
  districts: Array<{ id: BarcelonaDistrictId; name: string }>;
  centers: PublicCenter[];
  socialServices: PublicCenter[];
}

export type RevisionStatus = 'draft' | 'pending_review' | 'approved' | 'rejected';
export type RevisionSource = 'internal' | 'external_form' | 'excel_import';

export interface FieldDiff {
  path: string;
  label: string;
  changeType: 'added' | 'removed' | 'modified';
  weight: number;
  before?: unknown;
  after?: unknown;
}

export interface RevisionPayload {
  center: Center;
  internal?: CenterInternalData;
}

export interface Revision {
  id: string;
  centerId: string | null;
  status: RevisionStatus;
  source: RevisionSource;
  payload: RevisionPayload;
  diffs: FieldDiff[];
  diffScore: number;
  isNewCenter: boolean;
  reviewNote?: string | null;
  createdBy: string;
  createdAt: string;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
}

export interface Snapshot {
  id: string;
  centerId: string;
  versionNumber: number;
  published: Center;
  source: RevisionSource;
  diffSummary: FieldDiff[];
  publishedBy: string;
  publishedAt: string;
}
