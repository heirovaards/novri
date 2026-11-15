import ExcelJS from 'exceljs';
import type { ImportJobRow } from './save-import-job';

export async function buildImportErrorReport(headers: string[], rows: ImportJobRow[]): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Galat Impor');
  sheet.addRow([...headers, 'Keterangan']);

  for (const row of rows) {
    if (row.result.outcome === 'valid') continue;
    const keterangan = row.result.issues.map((issue) => issue.message).join(' ');
    sheet.addRow([...headers.map((header) => row.raw[header] ?? ''), keterangan]);
  }

  headers.forEach((_, index) => {
    sheet.getColumn(index + 1).width = 24;
  });
  sheet.getColumn(headers.length + 1).width = 60;

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
