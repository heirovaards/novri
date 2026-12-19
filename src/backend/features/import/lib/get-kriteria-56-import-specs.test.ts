import { describe, expect, it } from 'vitest';
import { refOptionTypeLabels, type RefOptionType } from '@shared/constants/ref-option-type-labels';
import { getKriteria56ImportSpecs } from './get-kriteria-56-import-specs';
import type { TableImportContext, TableImportRefOption } from './table-import-spec.type';

function makeContext(): TableImportContext {
  const byType = {} as Record<RefOptionType, TableImportRefOption[]>;
  const labelMapByType = {} as Record<RefOptionType, Map<string, TableImportRefOption>>;
  for (const type of Object.keys(refOptionTypeLabels) as RefOptionType[]) {
    byType[type] = [];
    labelMapByType[type] = new Map();
  }
  byType.jenis_tata_kelola = [{ id: 'jtk-1', label: 'Pendidikan' }];
  labelMapByType.jenis_tata_kelola = new Map([['pendidikan', { id: 'jtk-1', label: 'Pendidikan' }]]);

  return {
    prodiId: 'prodi-1',
    period: {
      id: 'period-1',
      status: 'open',
      instrumentVersion: 'lam-infokom-aps-2.1',
      createdAt: new Date('2026-01-01T00:00:00Z'),
      lockedAt: null,
      ts3: { id: 'y-2022', label: 'TS-3', startYear: 2022 },
      ts2: { id: 'y-2023', label: 'TS-2', startYear: 2023 },
      ts1: { id: 'y-2024', label: 'TS-1', startYear: 2024 },
      ts: { id: 'y-2025', label: 'TS', startYear: 2025 },
    },
    academicYears: { all: [], byLabel: new Map(), byStartYear: new Map() },
    refOptions: { byType, labelMapByType },
    dosen: { all: [], byNidn: new Map(), byNama: new Map() },
    mahasiswa: { all: [], byNim: new Map() },
    mitra: { all: [], byNama: new Map() },
    mataKuliah: { all: [], byKode: new Map() },
    profilLulusan: { all: [], byKode: new Map() },
    cpl: { all: [], byKode: new Map() },
    cpmk: { all: [], byKode: new Map(), byCplAndKode: new Map() },
    tridharma: { all: [], byKindAndJudul: new Map() },
  };
}

describe('getKriteria56ImportSpecs', () => {
  const specs = new Map(getKriteria56ImportSpecs().map((spec) => [spec.key, spec]));

  it('covers 51, 52, and 6', () => {
    expect([...specs.keys()]).toEqual(['51', '52', '6']);
  });

  it('validates 51 Jenis Tata Kelola ref-or-custom exclusivity', () => {
    const spec = specs.get('51')!;
    const ctx = makeContext();

    const bothSet = spec.validateRow(
      { 'Jenis Tata Kelola': 'Pendidikan', 'Jenis Tata Kelola Lainnya': 'Lainnya', 'Nama Sistem Informasi': 'SIA', Akses: 'Internet', 'Unit Kerja/SDM Pengelola': 'UTI' },
      2,
      ctx,
      {},
    );
    expect(bothSet.outcome).toBe('error');

    const valid = spec.validateRow(
      { 'Jenis Tata Kelola': 'Pendidikan', 'Jenis Tata Kelola Lainnya': '', 'Nama Sistem Informasi': 'SIA', Akses: 'internet', 'Unit Kerja/SDM Pengelola': 'UTI' },
      3,
      ctx,
      {},
    );
    expect(valid.outcome).toBe('valid');
    expect(valid.data).toEqual({ jenisId: 'jtk-1', jenisCustom: null, namaSistem: 'SIA', akses: 'internet', unitPengelola: 'UTI' });
  });

  it('validates 52 Sarana Pendidikan prasarana upsert shape', () => {
    const spec = specs.get('52')!;
    const ctx = makeContext();
    const state: Record<string, unknown> = { existingKeys: new Set(['ruang kelas a101']), seenKeys: new Set<string>() };

    const duplicateOfExisting = spec.validateRow(
      { 'Nama Prasarana': 'Ruang Kelas A101', 'Daya Tampung': '40', 'Luas Ruang (m2)': '64', Kepemilikan: 'M', Lisensi: 'L', Perangkat: 'Proyektor' },
      2,
      ctx,
      state,
    );
    expect(duplicateOfExisting.outcome).toBe('duplicate');
  });

  it('allows only one Visi Misi row per file and flags an existing period row as a duplicate', () => {
    const spec = specs.get('6')!;
    const ctx = makeContext();
    const row = { 'Visi PT': 'Visi PT', 'Visi UPPS': 'Visi UPPS', 'Visi Keilmuan PS': 'Visi Keilmuan', 'Misi PT': 'Misi PT', 'Misi UPPS': 'Misi UPPS' };

    const stateNoExisting: Record<string, unknown> = { existingKeys: false, seenKeys: new Set<string>() };
    const first = spec.validateRow(row, 2, ctx, stateNoExisting);
    expect(first.outcome).toBe('valid');
    const second = spec.validateRow(row, 3, ctx, stateNoExisting);
    expect(second.outcome).toBe('error');

    const stateExisting: Record<string, unknown> = { existingKeys: true, seenKeys: new Set<string>() };
    const dup = spec.validateRow(row, 2, ctx, stateExisting);
    expect(dup.outcome).toBe('duplicate');
  });
});
