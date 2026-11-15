import { dosenImportRowSchema } from '@shared/schemas/import/dosen-import-row.schema';
import type { ImportIssue, ImportRowResult } from '@shared/types/import-preview.type';

const PENDIDIKAN_TERAKHIR_VALUES = ['S1', 'S2', 'S3', 'Sp-1', 'Sp-2', 'Profesi'];
const JABATAN_FUNGSIONAL_VALUES = ['Tenaga Pengajar', 'Asisten Ahli', 'Lektor', 'Lektor Kepala', 'Guru Besar'];

function matchEnum(raw: string, values: string[]): string | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  return values.find((value) => value.toLowerCase() === trimmed.toLowerCase());
}

function parseYesNo(raw: string): boolean {
  return ['y', 'ya', 'yes'].includes(raw.trim().toLowerCase());
}

export function validateDosenImportRow(
  raw: Record<string, string>,
  rowNumber: number,
  context: { existingNidns: Set<string>; seenNidns: Set<string>; jabatanStrukturalByLabel: Map<string, string> },
): ImportRowResult {
  const issues: ImportIssue[] = [];

  const nidn = (raw['NIDN'] ?? '').trim();
  const nama = (raw['Nama'] ?? '').trim();
  const pendidikanRaw = raw['Pendidikan Terakhir'] ?? '';
  const jabatanFungsionalRaw = raw['Jabatan Fungsional'] ?? '';
  const dtprRaw = raw['DTPR pada TS'] ?? '';
  const jabatanStrukturalRaw = (raw['Jabatan Struktural'] ?? '').trim();

  let pendidikanTerakhir: string | null = null;
  if (pendidikanRaw.trim()) {
    const matched = matchEnum(pendidikanRaw, PENDIDIKAN_TERAKHIR_VALUES);
    if (!matched) issues.push({ column: 'Pendidikan Terakhir', value: pendidikanRaw, message: 'Pendidikan Terakhir tidak valid.' });
    pendidikanTerakhir = matched ?? null;
  }

  let jabatanFungsional: string | null = null;
  if (jabatanFungsionalRaw.trim()) {
    const matched = matchEnum(jabatanFungsionalRaw, JABATAN_FUNGSIONAL_VALUES);
    if (!matched) issues.push({ column: 'Jabatan Fungsional', value: jabatanFungsionalRaw, message: 'Jabatan Fungsional tidak valid.' });
    jabatanFungsional = matched ?? null;
  }

  if (jabatanStrukturalRaw && !context.jabatanStrukturalByLabel.has(jabatanStrukturalRaw.toLowerCase())) {
    issues.push({ column: 'Jabatan Struktural', value: jabatanStrukturalRaw, message: 'Jabatan Struktural tidak ditemukan pada daftar referensi.' });
  }

  const parsed = dosenImportRowSchema.safeParse({
    nidn,
    nama,
    pendidikanTerakhir,
    jabatanFungsional,
    isDtpr: parseYesNo(dtprRaw),
    jabatanStrukturalLabel: jabatanStrukturalRaw || null,
  });

  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const field = String(issue.path[0]);
      const column = field === 'nidn' ? 'NIDN' : field === 'nama' ? 'Nama' : field;
      const value = field === 'nidn' ? nidn : field === 'nama' ? nama : '';
      issues.push({ column, value, message: issue.message });
    }
  }

  if (issues.length > 0) {
    return { row: rowNumber, outcome: 'error', issues };
  }

  if (context.seenNidns.has(nidn)) {
    return { row: rowNumber, outcome: 'error', issues: [{ column: 'NIDN', value: nidn, message: 'NIDN sudah muncul pada baris lain di file ini.' }] };
  }
  context.seenNidns.add(nidn);

  const data = parsed.data;

  if (context.existingNidns.has(nidn)) {
    return {
      row: rowNumber,
      outcome: 'duplicate',
      data,
      issues: [{ column: 'NIDN', value: nidn, message: 'NIDN sudah terdaftar. Centang "Perbarui data yang sudah ada" untuk memperbarui.' }],
    };
  }

  return { row: rowNumber, outcome: 'valid', data, issues: [] };
}
