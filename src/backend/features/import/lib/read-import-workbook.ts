import ExcelJS from 'exceljs';
import { DomainError } from '../../../shared/domain-error';

const MAX_FILE_BYTES = 2 * 1024 * 1024;
const MAX_DATA_ROWS = 2000;

function stringifyCellValue(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return '';
    return value.toISOString().slice(0, 10);
  }
  if (typeof value === 'object') {
    if ('richText' in value && Array.isArray((value as { richText: unknown[] }).richText)) {
      return (value as { richText: { text?: unknown }[] }).richText
        .map((part) => (part?.text === null || part?.text === undefined ? '' : String(part.text)))
        .join('')
        .trim();
    }
    if ('text' in value) {
      const text = (value as { text?: unknown }).text;
      return text === null || text === undefined ? '' : String(text).trim();
    }
    if ('result' in value) {
      return stringifyCellValue((value as { result?: unknown }).result);
    }
  }
  return String(value).trim();
}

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
    headers[colNumber - 1] = stringifyCellValue(cell.value);
  });

  const rows: Record<string, string>[] = [];
  for (let rowNumber = 2; rowNumber <= worksheet.rowCount; rowNumber++) {
    const row = worksheet.getRow(rowNumber);
    const isEmpty = headers.every((_, index) => stringifyCellValue(row.getCell(index + 1).value) === '');
    if (isEmpty) continue;

    const record: Record<string, string> = {};
    headers.forEach((header, index) => {
      record[header] = stringifyCellValue(row.getCell(index + 1).value);
    });
    rows.push(record);
  }

  if (rows.length > MAX_DATA_ROWS) {
    throw new DomainError('INVALID_INPUT', `Maksimum ${MAX_DATA_ROWS} baris data per file.`);
  }

  return { headers, rows };
}
