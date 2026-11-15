import { mahasiswaImportRowSchema } from '@shared/schemas/import/mahasiswa-import-row.schema';
import { mahasiswaStatusLabels } from '@shared/constants/mahasiswa-status-labels';
import type { ImportIssue, ImportRowResult } from '@shared/types/import-preview.type';

const JALUR_VALUES: Record<string, 'reguler' | 'rpl'> = { reguler: 'reguler', rpl: 'rpl' };

function matchJalur(raw: string): 'reguler' | 'rpl' | undefined {
  return JALUR_VALUES[raw.trim().toLowerCase()];
}

function matchStatus(raw: string): keyof typeof mahasiswaStatusLabels | undefined {
  const trimmed = raw.trim().toLowerCase();
  const entry = Object.entries(mahasiswaStatusLabels).find(([, label]) => label.toLowerCase() === trimmed);
  return entry?.[0] as keyof typeof mahasiswaStatusLabels | undefined;
}

function parseYesNo(raw: string): boolean {
  return ['y', 'ya', 'yes'].includes(raw.trim().toLowerCase());
}

export function validateMahasiswaImportRow(
  raw: Record<string, string>,
  rowNumber: number,
  context: { existingNims: Set<string>; seenNims: Set<string>; academicYearByStartYear: Map<number, string> },
): ImportRowResult {
  const issues: ImportIssue[] = [];

  const nim = (raw['NIM'] ?? '').trim();
  const nama = (raw['Nama'] ?? '').trim();
  const angkatanRaw = (raw['Angkatan'] ?? '').trim();
  const jalurRaw = raw['Jalur'] ?? '';
  const afirmasiRaw = raw['Afirmasi'] ?? '';
  const kebutuhanKhususRaw = raw['Kebutuhan Khusus'] ?? '';
  const statusRaw = raw['Status'] ?? '';

  const angkatanStartYear = Number(angkatanRaw);
  if (!angkatanRaw || !Number.isInteger(angkatanStartYear)) {
    issues.push({ column: 'Angkatan', value: angkatanRaw, message: 'Angkatan harus berupa tahun (YYYY).' });
  } else if (!context.academicYearByStartYear.has(angkatanStartYear)) {
    issues.push({ column: 'Angkatan', value: angkatanRaw, message: 'Angkatan tidak ditemukan pada daftar tahun akademik.' });
  }

  const jalur = matchJalur(jalurRaw);
  if (!jalur) issues.push({ column: 'Jalur', value: jalurRaw, message: 'Jalur harus "Reguler" atau "RPL".' });

  const status = matchStatus(statusRaw);
  if (!status) issues.push({ column: 'Status', value: statusRaw, message: 'Status tidak valid.' });

  const parsed = mahasiswaImportRowSchema.safeParse({
    nim,
    nama,
    angkatanStartYear: Number.isInteger(angkatanStartYear) ? angkatanStartYear : 0,
    jalur: jalur ?? 'reguler',
    isAfirmasi: parseYesNo(afirmasiRaw),
    isKebutuhanKhusus: parseYesNo(kebutuhanKhususRaw),
    status: status ?? 'aktif',
  });

  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const field = String(issue.path[0]);
      const column = field === 'nim' ? 'NIM' : field === 'nama' ? 'Nama' : field;
      const value = field === 'nim' ? nim : field === 'nama' ? nama : '';
      issues.push({ column, value, message: issue.message });
    }
  }

  if (issues.length > 0) {
    return { row: rowNumber, outcome: 'error', issues };
  }

  if (context.seenNims.has(nim)) {
    return { row: rowNumber, outcome: 'error', issues: [{ column: 'NIM', value: nim, message: 'NIM sudah muncul pada baris lain di file ini.' }] };
  }
  context.seenNims.add(nim);

  const data = { ...parsed.data!, angkatanYearId: context.academicYearByStartYear.get(angkatanStartYear)! };

  if (context.existingNims.has(nim)) {
    return {
      row: rowNumber,
      outcome: 'duplicate',
      data,
      issues: [{ column: 'NIM', value: nim, message: 'NIM sudah terdaftar. Centang "Perbarui data yang sudah ada" untuk memperbarui.' }],
    };
  }

  return { row: rowNumber, outcome: 'valid', data, issues: [] };
}
