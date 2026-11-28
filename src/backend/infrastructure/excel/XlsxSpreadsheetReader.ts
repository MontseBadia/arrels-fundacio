import * as XLSX from 'xlsx';
import type { SpreadsheetReaderPort } from '@/backend/catalog/domain/ports/SpreadsheetReaderPort';

export class XlsxSpreadsheetReader implements SpreadsheetReaderPort {
  readRows(filePath: string): string[][] {
    const wb = XLSX.readFile(filePath);
    const sheetName = wb.SheetNames[0];
    return XLSX.utils.sheet_to_json<string[]>(wb.Sheets[sheetName], {
      header: 1,
      defval: '',
      raw: false,
    });
  }
}
