import ExcelJS from 'exceljs';
import { DomainError } from '../../../shared/domain-error';

const MAX_FILE_BYTES = 2 * 1024 * 1024;
const MAX_DATA_ROWS = 2000;

export async function readImportWorkbook(buffer: Buffer): Promise<{ headers: string[]; rows: Record<string, string>[] }> {
  if (buffer.byteLength > MAX_FILE_BYTES) {
    throw new DomainError('INVALID_INPUT', 'Ukuran file melebihi 2 MB.');
  }

  const workbook = new ExcelJS.Workbook();
  // exceljs pulls in an old @types/node (via fast-csv) whose Buffer type conflicts with ours; cast via the
  // library's own parameter type (rather than naming "Buffer" directly) to bridge the two.
  await workbook.xlsx.load(buffer as unknown as Parameters<typeof workbook.xlsx.load>[0]);
  const worksheet = workbook.worksheets[0];
  if (!worksheet) throw new DomainError('INVALID_INPUT', 'File tidak memiliki data.');

  const headers: string[] = [];
  worksheet.getRow(1).eachCell({ includeEmpty: false }, (cell, colNumber) => {
    headers[colNumber - 1] = String(cell.value ?? '').trim();
  });

  const rows: Record<string, string>[] = [];
  for (let rowNumber = 2; rowNumber <= worksheet.rowCount; rowNumber++) {
    const row = worksheet.getRow(rowNumber);
    const isEmpty = headers.every((_, index) => {
      const value = row.getCell(index + 1).value;
      return value === null || value === undefined || String(value).trim() === '';
    });
    if (isEmpty) continue;

    const record: Record<string, string> = {};
    headers.forEach((header, index) => {
      const value = row.getCell(index + 1).value;
      record[header] = value === null || value === undefined ? '' : String(value).trim();
    });
    rows.push(record);
  }

  if (rows.length > MAX_DATA_ROWS) {
    throw new DomainError('INVALID_INPUT', `Maksimum ${MAX_DATA_ROWS} baris data per file.`);
  }

  return { headers, rows };
}
