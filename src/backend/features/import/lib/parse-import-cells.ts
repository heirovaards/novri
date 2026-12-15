import type { ImportIssue } from '@shared/types/import-preview.type';

function readCell(raw: Record<string, string>, column: string): string {
  return (raw[column] ?? '').trim();
}

function parseNonNegativeInteger(
  raw: Record<string, string>,
  column: string,
  issues: ImportIssue[],
  options?: { required?: boolean; min?: number; max?: number },
): number | null {
  const value = readCell(raw, column);
  if (!value) {
    if (options?.required) issues.push({ column, value, message: `${column} wajib diisi.` });
    return null;
  }
  const normalized = value.replace(/\s+/g, '');
  if (!/^-?\d+$/.test(normalized)) {
    issues.push({ column, value, message: `${column} harus berupa bilangan bulat.` });
    return null;
  }
  const parsed = Number.parseInt(normalized, 10);
  const min = options?.min ?? 0;
  if (parsed < min) {
    issues.push({ column, value, message: `${column} minimal ${min}.` });
    return null;
  }
  if (options?.max !== undefined && parsed > options.max) {
    issues.push({ column, value, message: `${column} maksimal ${options.max}.` });
    return null;
  }
  return parsed;
}

function parseNonNegativeDecimal(
  raw: Record<string, string>,
  column: string,
  issues: ImportIssue[],
  options?: { required?: boolean; max?: number; decimals?: number },
): string | null {
  const value = readCell(raw, column);
  if (!value) {
    if (options?.required) issues.push({ column, value, message: `${column} wajib diisi.` });
    return null;
  }
  const normalized = value.replace(/\s+/g, '').replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) {
    issues.push({ column, value, message: `${column} harus berupa angka desimal valid.` });
    return null;
  }
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed < 0) {
    issues.push({ column, value, message: `${column} tidak boleh negatif.` });
    return null;
  }
  if (options?.max !== undefined && parsed > options.max) {
    issues.push({ column, value, message: `${column} maksimal ${options.max}.` });
    return null;
  }
  return parsed.toFixed(options?.decimals ?? 2);
}

function parseRupiah(raw: Record<string, string>, column: string, issues: ImportIssue[], options?: { required?: boolean }): number | null {
  const value = readCell(raw, column);
  if (!value) {
    if (options?.required) issues.push({ column, value, message: `${column} wajib diisi.` });
    return null;
  }
  // Strip optional "Rp" prefix, spaces, and thousand-separator dots (e.g. "150.000.000")
  let cleaned = value.replace(/^rp\.?\s*/i, '').replace(/\s+/g, '');
  if (/^\d{1,3}(\.\d{3})+$/.test(cleaned)) {
    cleaned = cleaned.replace(/\./g, '');
  } else if (/^\d{1,3}(,\d{3})+$/.test(cleaned)) {
    cleaned = cleaned.replace(/,/g, '');
  }
  if (!/^\d+$/.test(cleaned)) {
    issues.push({ column, value, message: `${column} harus berupa bilangan bulat rupiah (>= 0).` });
    return null;
  }
  const parsed = Number(cleaned);
  if (!Number.isSafeInteger(parsed) || parsed < 0) {
    issues.push({ column, value, message: `${column} tidak valid atau terlalu besar.` });
    return null;
  }
  return parsed;
}

function parseBooleanYN(
  raw: Record<string, string>,
  column: string,
  issues: ImportIssue[],
  options?: { required?: boolean; defaultValue?: boolean },
): boolean {
  const value = readCell(raw, column);
  if (!value) {
    if (options?.required) issues.push({ column, value, message: `${column} wajib diisi (Y atau N).` });
    return options?.defaultValue ?? false;
  }
  const upper = value.toUpperCase();
  if (upper === 'Y' || upper === 'YA' || upper === 'YES' || upper === 'TRUE' || upper === '1') return true;
  if (upper === 'N' || upper === 'TIDAK' || upper === 'NO' || upper === 'FALSE' || upper === '0') return false;
  issues.push({ column, value, message: `${column} harus bernilai Y atau N.` });
  return options?.defaultValue ?? false;
}

function parseIsoDate(raw: Record<string, string>, column: string, issues: ImportIssue[], options?: { required?: boolean }): string | null {
  const value = readCell(raw, column);
  if (!value) {
    if (options?.required) issues.push({ column, value, message: `${column} wajib diisi (format YYYY-MM-DD).` });
    return null;
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    issues.push({ column, value, message: `${column} harus berformat YYYY-MM-DD (mis. 2025-08-15).` });
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const candidate = new Date(Date.UTC(year, month - 1, day));
  if (candidate.getUTCFullYear() !== year || candidate.getUTCMonth() + 1 !== month || candidate.getUTCDate() !== day) {
    issues.push({ column, value, message: `${column} bukan tanggal kalender yang valid.` });
    return null;
  }
  return value;
}

function parseRequiredText(raw: Record<string, string>, column: string, issues: ImportIssue[]): string {
  const value = readCell(raw, column);
  if (!value) issues.push({ column, value, message: `${column} wajib diisi.` });
  return value;
}

function parseOptionalText(raw: Record<string, string>, column: string): string | null {
  const value = readCell(raw, column);
  return value || null;
}

export const parseImportCells = {
  readCell,
  requiredText: parseRequiredText,
  optionalText: parseOptionalText,
  nonNegInt: parseNonNegativeInteger,
  nonNegDecimal: parseNonNegativeDecimal,
  rupiah: parseRupiah,
  boolYN: parseBooleanYN,
  isoDate: parseIsoDate,
};
