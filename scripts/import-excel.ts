import fs from 'node:fs';
import path from 'node:path';
import { ImportLegacyExcelUseCase } from '@/backend/catalog/application/import/ImportLegacyExcelUseCase';
import { XlsxSpreadsheetReader } from '@/backend/infrastructure/excel/XlsxSpreadsheetReader';
import { SqliteCenterRepository } from '@/backend/infrastructure/persistence/sqlite/SqliteCenterRepository';
import { closeSqliteDb, getSqliteDb } from '@/backend/infrastructure/persistence/sqlite/SqliteConnection';
import { SqliteRevisionRepository } from '@/backend/infrastructure/persistence/sqlite/SqliteRevisionRepository';
import { SqliteSnapshotRepository } from '@/backend/infrastructure/persistence/sqlite/SqliteSnapshotRepository';

function main() {
  const excelPath = path.resolve(process.cwd(), 'docs', 'local', 'BDD Recursos - Guia de carrer.xlsx');
  if (!fs.existsSync(excelPath)) {
    console.error(`No se encuentra el Excel en ${excelPath}. Cópialo a docs/local/ (carpeta privada, fuera de git).`);
    process.exit(1);
  }
  const db = getSqliteDb();

  const useCase = new ImportLegacyExcelUseCase(
    new XlsxSpreadsheetReader(),
    new SqliteCenterRepository(db),
    new SqliteRevisionRepository(db),
    new SqliteSnapshotRepository(db)
  );

  const summary = useCase.execute(excelPath);
  console.log('Importación completada:', JSON.stringify(summary, null, 2));
  closeSqliteDb();
}

main();
