import type Database from 'better-sqlite3';
import { GenerateGuidePdfUseCase } from '@/backend/catalog/application/frontoffice/GenerateGuidePdfUseCase';
import { GetPublicCatalogUseCase } from '@/backend/catalog/application/frontoffice/GetPublicCatalogUseCase';
import type { CenterRepository } from '@/backend/catalog/domain/ports/CenterRepository';
import type { PdfGeneratorPort } from '@/backend/catalog/domain/ports/PdfGeneratorPort';
import { PdfKitGuideGenerator } from './pdf/PdfKitGuideGenerator';
import { SqliteCenterRepository } from './persistence/sqlite/SqliteCenterRepository';
import { getSqliteDb } from './persistence/sqlite/SqliteConnection';

export const DEFAULT_PUBLIC_GUIDE_URL =
  'https://www.arrelsfundacio.org/es/guia-practica/';

export interface FrontofficeContainer {
  centerRepository: CenterRepository;
  pdfGenerator: PdfGeneratorPort;
  getPublicCatalogUseCase: GetPublicCatalogUseCase;
  generateGuidePdfUseCase: GenerateGuidePdfUseCase;
}

export function resolvePublicGuideUrl(): string {
  return process.env.NEXT_PUBLIC_GUIDE_URL || DEFAULT_PUBLIC_GUIDE_URL;
}

export function createFrontofficeContainer(db?: Database.Database): FrontofficeContainer {
  const database = db ?? getSqliteDb();
  const centerRepository = new SqliteCenterRepository(database);
  const pdfGenerator = new PdfKitGuideGenerator();
  const guideUrl = resolvePublicGuideUrl();

  return {
    centerRepository,
    pdfGenerator,
    getPublicCatalogUseCase: new GetPublicCatalogUseCase(centerRepository),
    generateGuidePdfUseCase: new GenerateGuidePdfUseCase(
      centerRepository,
      pdfGenerator,
      guideUrl
    ),
  };
}

export function getFrontofficeContainer(): FrontofficeContainer {
  return createFrontofficeContainer(getSqliteDb());
}
