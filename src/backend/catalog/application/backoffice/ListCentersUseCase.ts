import type { CenterRepository } from '../../domain/ports/CenterRepository';
import type { RevisionRepository } from '../../domain/ports/RevisionRepository';
import type {
  AccessType,
  BarcelonaDistrictId,
  Center,
  CenterInternalData,
  CenterStatus,
  ServiceCategory,
  SocialServicesBlock,
} from '../../domain/types';

export interface ListCentersFilters {
  search?: string;
  status?: CenterStatus | 'all';
  district?: BarcelonaDistrictId | 'all';
  category?: ServiceCategory | 'all';
  accessType?: AccessType | 'all';
  hasPendingRevision?: boolean;
}

export interface BackofficeCenterListItem {
  id: string;
  name: string;
  address: string;
  district: BarcelonaDistrictId;
  status: CenterStatus;
  socialServicesBlock: SocialServicesBlock;
  lastReviewedAt: string | null;
  externalEditToken: string | null;
  serviceCount: number;
  directServiceCount: number;
  categories: ServiceCategory[];
  hasPublishedVersion: boolean;
  pendingRevisionCount: number;
  latestPendingRevisionId: string | null;
  maxPendingDiffScore: number | null;
  updatedAt: string;
  published: Center | null;
  internal: CenterInternalData;
}

export class ListCentersUseCase {
  constructor(
    private readonly centerRepo: CenterRepository,
    private readonly revisionRepo: RevisionRepository
  ) {}

  execute(filters: ListCentersFilters = {}): { centers: BackofficeCenterListItem[]; total: number } {
    const allCenters = this.centerRepo.listAll();
    const pendingRevisions = this.revisionRepo.list('pending_review');
    const draftRevisions = this.revisionRepo.list('draft');

    const pendingByCenter = new Map<string, typeof pendingRevisions>();
    for (const rev of pendingRevisions) {
      if (!rev.centerId) continue;
      const list = pendingByCenter.get(rev.centerId) ?? [];
      list.push(rev);
      pendingByCenter.set(rev.centerId, list);
    }

    const fallbackCenterData = new Map<string, Center>();
    for (const rev of [...pendingRevisions, ...draftRevisions]) {
      if (rev.centerId && !fallbackCenterData.has(rev.centerId)) {
        fallbackCenterData.set(rev.centerId, rev.payload.center);
      }
    }

    const searchTerm = filters.search?.trim().toLowerCase() ?? '';

    const items: BackofficeCenterListItem[] = [];
    for (const record of allCenters) {
      const effectiveCenter = record.published ?? fallbackCenterData.get(record.id) ?? null;
      const pendingList = pendingByCenter.get(record.id) ?? [];

      if (filters.status && filters.status !== 'all' && record.status !== filters.status) {
        continue;
      }

      if (filters.district && filters.district !== 'all' && record.district !== filters.district) {
        continue;
      }

      const services = effectiveCenter?.services ?? [];

      if (filters.category && filters.category !== 'all') {
        const hasCat = services.some((s) => s.category === filters.category);
        if (!hasCat) continue;
      }

      if (filters.accessType && filters.accessType !== 'all') {
        const hasAccess = services.some((s) => s.accessType === filters.accessType);
        if (!hasAccess) continue;
      }

      if (filters.hasPendingRevision === true && pendingList.length === 0) {
        continue;
      }
      if (filters.hasPendingRevision === false && pendingList.length > 0) {
        continue;
      }

      if (searchTerm) {
        const haystack = [
          effectiveCenter?.name,
          effectiveCenter?.address,
          record.district,
          effectiveCenter?.publicPhone,
          record.internal.contactName,
          record.internal.callerName,
          ...services.flatMap((s) => [s.category, s.name, ...(s.subServices ?? [])]),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();

        if (!haystack.includes(searchTerm)) {
          continue;
        }
      }

      const categories = Array.from(new Set(services.map((s) => s.category)));
      const directServiceCount = services.filter(
        (s) => s.status === 'active' && s.accessType === 'direct_access'
      ).length;

      items.push({
        id: record.id,
        name: effectiveCenter?.name ?? record.id,
        address: effectiveCenter?.address ?? '',
        district: record.district,
        status: record.status,
        socialServicesBlock: record.socialServicesBlock,
        lastReviewedAt: record.lastReviewedAt,
        externalEditToken: record.externalEditToken,
        serviceCount: services.length,
        directServiceCount,
        categories,
        hasPublishedVersion: record.published !== null,
        pendingRevisionCount: pendingList.length,
        latestPendingRevisionId: pendingList[0]?.id ?? null,
        maxPendingDiffScore: pendingList[0]?.diffScore ?? null,
        updatedAt: record.updatedAt,
        published: record.published,
        internal: record.internal,
      });
    }

    return { centers: items, total: items.length };
  }
}
