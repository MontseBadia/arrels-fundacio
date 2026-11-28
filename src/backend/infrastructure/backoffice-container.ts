import type Database from 'better-sqlite3';
import { LoginStaffUseCase } from '@/backend/auth/application/LoginStaffUseCase';
import { VerifySessionUseCase } from '@/backend/auth/application/VerifySessionUseCase';
import { HmacSessionTokenService } from '@/backend/auth/infrastructure/HmacSessionTokenService';
import { ScryptPasswordHasher } from '@/backend/auth/infrastructure/ScryptPasswordHasher';
import { SqliteStaffUserRepository } from '@/backend/auth/infrastructure/SqliteStaffUserRepository';
import { ApproveRevisionUseCase } from '@/backend/catalog/application/backoffice/ApproveRevisionUseCase';
import { CreateCenterUseCase } from '@/backend/catalog/application/backoffice/CreateCenterUseCase';
import { EditPendingRevisionUseCase } from '@/backend/catalog/application/backoffice/EditPendingRevisionUseCase';
import { FindCenterContactsUseCase } from '@/backend/catalog/application/backoffice/FindCenterContactsUseCase';
import { GetCenterDetailUseCase } from '@/backend/catalog/application/backoffice/GetCenterDetailUseCase';
import { GetCenterHistoryUseCase } from '@/backend/catalog/application/backoffice/GetCenterHistoryUseCase';
import { GetExternalFormUseCase } from '@/backend/catalog/application/backoffice/GetExternalFormUseCase';
import { GetRevisionDetailUseCase } from '@/backend/catalog/application/backoffice/GetRevisionDetailUseCase';
import { ListCentersUseCase } from '@/backend/catalog/application/backoffice/ListCentersUseCase';
import { ListPendingRevisionsUseCase } from '@/backend/catalog/application/backoffice/ListPendingRevisionsUseCase';
import { RejectRevisionUseCase } from '@/backend/catalog/application/backoffice/RejectRevisionUseCase';
import { ResolveCenterLocationUseCase } from '@/backend/catalog/application/backoffice/ResolveCenterLocationUseCase';
import { RotateExternalTokenUseCase } from '@/backend/catalog/application/backoffice/RotateExternalTokenUseCase';
import { SaveRevisionUseCase } from '@/backend/catalog/application/backoffice/SaveRevisionUseCase';
import { SubmitExternalProposalUseCase } from '@/backend/catalog/application/backoffice/SubmitExternalProposalUseCase';
import { ToggleCenterOrServiceStatusUseCase } from '@/backend/catalog/application/backoffice/ToggleCenterOrServiceStatusUseCase';
import type { PlaceContactSource } from '@/backend/catalog/domain/ports/PlaceContactPort';
import { expandGoogleMapsShortLink } from './geocoding/expandGoogleMapsShortLink';
import { GooglePlacesContactSource } from './geocoding/GooglePlacesContactSource';
import { HttpWebsiteContactScraper } from './geocoding/HttpWebsiteContactScraper';
import { NominatimGeocoder } from './geocoding/NominatimGeocoder';
import { OsmContactSource } from './geocoding/OsmContactSource';
import { SqliteCenterRepository } from './persistence/sqlite/SqliteCenterRepository';
import { getSqliteDb } from './persistence/sqlite/SqliteConnection';
import { SqliteRevisionRepository } from './persistence/sqlite/SqliteRevisionRepository';
import { SqliteSnapshotRepository } from './persistence/sqlite/SqliteSnapshotRepository';

export interface BackofficeContainer {
  loginStaff: LoginStaffUseCase;
  verifySession: VerifySessionUseCase;
  listCenters: ListCentersUseCase;
  getCenterDetail: GetCenterDetailUseCase;
  createCenter: CreateCenterUseCase;
  toggleCenterOrServiceStatus: ToggleCenterOrServiceStatusUseCase;
  rotateExternalToken: RotateExternalTokenUseCase;
  getCenterHistory: GetCenterHistoryUseCase;
  listPendingRevisions: ListPendingRevisionsUseCase;
  getRevisionDetail: GetRevisionDetailUseCase;
  saveRevision: SaveRevisionUseCase;
  editPendingRevision: EditPendingRevisionUseCase;
  approveRevision: ApproveRevisionUseCase;
  rejectRevision: RejectRevisionUseCase;
  getExternalForm: GetExternalFormUseCase;
  submitExternalProposal: SubmitExternalProposalUseCase;
  resolveCenterLocation: ResolveCenterLocationUseCase;
  findCenterContacts: FindCenterContactsUseCase;
}

let testDbOverride: Database.Database | null = null;

export function setBackofficeTestDb(db: Database.Database | null): void {
  testDbOverride = db;
}

export function createBackofficeContainer(db?: Database.Database): BackofficeContainer {
  const database = db ?? testDbOverride ?? getSqliteDb();

  const staffUserRepo = new SqliteStaffUserRepository(database);
  const passwordHasher = new ScryptPasswordHasher();
  const sessionTokenService = new HmacSessionTokenService();

  const centerRepo = new SqliteCenterRepository(database);
  const revisionRepo = new SqliteRevisionRepository(database);
  const snapshotRepo = new SqliteSnapshotRepository(database);

  const contactSources: PlaceContactSource[] = [];
  const googlePlaces = GooglePlacesContactSource.fromEnv();
  if (googlePlaces) contactSources.push(googlePlaces);
  contactSources.push(new OsmContactSource());

  return {
    loginStaff: new LoginStaffUseCase(staffUserRepo, passwordHasher, sessionTokenService),
    verifySession: new VerifySessionUseCase(sessionTokenService, staffUserRepo),
    listCenters: new ListCentersUseCase(centerRepo, revisionRepo),
    getCenterDetail: new GetCenterDetailUseCase(centerRepo, revisionRepo, snapshotRepo),
    createCenter: new CreateCenterUseCase(centerRepo, revisionRepo, snapshotRepo),
    toggleCenterOrServiceStatus: new ToggleCenterOrServiceStatusUseCase(centerRepo, snapshotRepo),
    rotateExternalToken: new RotateExternalTokenUseCase(centerRepo),
    getCenterHistory: new GetCenterHistoryUseCase(centerRepo, snapshotRepo),
    listPendingRevisions: new ListPendingRevisionsUseCase(revisionRepo),
    getRevisionDetail: new GetRevisionDetailUseCase(revisionRepo, centerRepo),
    saveRevision: new SaveRevisionUseCase(centerRepo, revisionRepo),
    editPendingRevision: new EditPendingRevisionUseCase(revisionRepo, centerRepo),
    approveRevision: new ApproveRevisionUseCase(revisionRepo, centerRepo, snapshotRepo),
    rejectRevision: new RejectRevisionUseCase(revisionRepo),
    getExternalForm: new GetExternalFormUseCase(centerRepo, revisionRepo),
    submitExternalProposal: new SubmitExternalProposalUseCase(centerRepo, revisionRepo),
    resolveCenterLocation: new ResolveCenterLocationUseCase(
      new NominatimGeocoder(),
      expandGoogleMapsShortLink
    ),
    findCenterContacts: new FindCenterContactsUseCase(
      contactSources,
      new HttpWebsiteContactScraper()
    ),
  };
}

export function getBackofficeContainer(): BackofficeContainer {
  return createBackofficeContainer();
}
