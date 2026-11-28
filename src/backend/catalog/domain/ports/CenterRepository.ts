import type {
  Center,
  CenterInternalData,
  CenterRecord,
  CenterStatus,
  PublicCatalog,
} from '../types';

export interface UpsertCenterInput {
  id: string;
  status: CenterStatus;
  district: Center['district'];
  socialServicesBlock: Center['socialServicesBlock'];
  published: Center | null;
  internal: CenterInternalData;
  externalEditToken: string | null;
  lastReviewedAt: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface CenterRepository {
  getPublicCatalog(): PublicCatalog;
  listAll(): CenterRecord[];
  findById(id: string): CenterRecord | null;
  findByExternalToken(token: string): CenterRecord | null;
  save(input: UpsertCenterInput): CenterRecord;
  updateExternalToken(centerId: string, token: string): void;
}
