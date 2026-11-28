export interface SpreadsheetReaderPort {
  readRows(filePath: string): string[][];
}
