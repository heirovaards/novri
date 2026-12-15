import { describe, expect, it } from 'vitest';
import { refOptionTypeLabels, type RefOptionType } from '@shared/constants/ref-option-type-labels';
import { getKriteria1ImportSpecs } from './get-kriteria-1-import-specs';
import type { TableImportContext, TableImportRefOption } from './table-import-spec.type';

function makeContext(): TableImportContext {
  const byType = {} as Record<RefOptionType, TableImportRefOption[]>;
  const labelMapByType = {} as Record<RefOptionType, Map<string, TableImportRefOption>>;
  for (const type of Object.keys(refOptionTypeLabels) as RefOptionType[]) {
    byType[type] = [];
    labelMapByType[type] = new Map();
  }
  byType.sumber_dana = [{ id: 'sd-1', label: 'Dana dari PT' }];
  labelMapByType.sumber_dana = new Map([['dana dari pt', { id: 'sd-1', label: 'Dana dari PT' }]]);
  byType.penggunaan_dana = [{ id: 'pd-1', label: 'Operasional Pembelajaran' }];
  labelMapByType.penggunaan_dana = new Map([['operasional pembelajaran', { id: 'pd-1', label: 'Operasional Pembelajaran' }]]);
  byType.jenis_tendik = [{ id: 'jt-1', label: 'Pustakawan' }];
  labelMapByType.jenis_tendik = new Map([['pustakawan', { id: 'jt-1', label: 'Pustakawan' }]]);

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
    dosen: {
      all: [{ id: 'dosen-1', nidn: '0310108001', nama: '[Nama Dosen 1]', isDtprTs: true }],
      byNidn: new Map([['0310108001', { id: 'dosen-1', nidn: '0310108001', nama: '[Nama Dosen 1]', isDtprTs: true }]]),
      byNama: new Map(),
    },
    mahasiswa: { all: [], byNim: new Map() },
    mitra: { all: [], byNama: new Map() },
    mataKuliah: { all: [], byKode: new Map() },
    profilLulusan: { all: [], byKode: new Map() },
    cpl: { all: [], byKode: new Map() },
    cpmk: { all: [], byKode: new Map(), byCplAndKode: new Map() },
    tridharma: { all: [], byKindAndJudul: new Map() },
  };
}

describe('getKriteria1ImportSpecs', () => {
  const specs = new Map(getKriteria1ImportSpecs().map((spec) => [spec.key, spec]));

  it('covers all 6 Kriteria 1 tables', () => {
    expect([...specs.keys()]).toEqual(['1a1', '1a2', '1a3', '1a4', '1a5', '1b']);
  });

  it('validates 1a2 ref-or-custom exclusivity and rupiah parsing', () => {
    const spec = specs.get('1a2')!;
    const ctx = makeContext();
    const state: Record<string, unknown> = {};

    const validRef = spec.validateRow(
      { 'Sumber Pendanaan': 'Dana dari PT', 'Sumber Lainnya': '', 'TS-2 (Rp)': '150.000.000', 'TS-1 (Rp)': '175000000', 'TS (Rp)': 'Rp 200.000.000' },
      2,
      ctx,
      state,
    );
    expect(validRef.outcome).toBe('valid');
    expect(validRef.data).toEqual({
      kategoriId: 'sd-1',
      labelCustom: null,
      amountTs2: 150000000,
      amountTs1: 175000000,
      amountTs: 200000000,
    });

    const bothSet = spec.validateRow(
      { 'Sumber Pendanaan': 'Dana dari PT', 'Sumber Lainnya': 'Hibah', 'TS-2 (Rp)': '0', 'TS-1 (Rp)': '0', 'TS (Rp)': '0' },
      3,
      ctx,
      state,
    );
    expect(bothSet.outcome).toBe('error');

    const neitherSet = spec.validateRow(
      { 'Sumber Pendanaan': '', 'Sumber Lainnya': '', 'TS-2 (Rp)': '0', 'TS-1 (Rp)': '0', 'TS (Rp)': '0' },
      4,
      ctx,
      state,
    );
    expect(neitherSet.outcome).toBe('error');
  });

  it('validates 1a4 EWMP with both TS and explicit academic year strings', () => {
    const spec = specs.get('1a4')!;
    const ctx = makeContext();

    const validExplicit = spec.validateRow(
      {
        'NIDN DTPR': '0310108001',
        'Tahun Akademik': '2025/2026',
        'SKS PS Sendiri': '6,5',
        'SKS PS Lain PT Sendiri': '0',
        'SKS PT Lain': '0',
        'SKS Penelitian': '3',
        'SKS PkM': '2',
        'SKS Manajemen PT Sendiri': '2',
        'SKS Manajemen PT Lain': '0',
      },
      2,
      ctx,
      {},
    );
    expect(validExplicit.outcome).toBe('valid');
    expect(validExplicit.data).toMatchObject({ dosenId: 'dosen-1', academicYearId: 'y-2025', sksPsSendiri: '6.50' });

    const wrongYear = spec.validateRow({ 'NIDN DTPR': '0310108001', 'Tahun Akademik': 'TS-1' }, 3, ctx, {});
    expect(wrongYear.outcome).toBe('error');
  });

  it('validates 1b SPMI unit Lainnya rule', () => {
    const spec = specs.get('1b')!;
    const ctx = makeContext();

    expect(
      spec.validateRow({ 'Unit SPMI': 'Lainnya', 'Unit SPMI Lainnya': '', 'Nama Unit SPMI': 'Tim Mutu' }, 2, ctx, {}).outcome,
    ).toBe('error');
    expect(
      spec.validateRow({ 'Unit SPMI': 'PT', 'Unit SPMI Lainnya': 'Extra', 'Nama Unit SPMI': 'LPM' }, 3, ctx, {}).outcome,
    ).toBe('error');
    expect(
      spec.validateRow(
        {
          'Unit SPMI': 'Lainnya',
          'Unit SPMI Lainnya': 'Gugus Khusus',
          'Nama Unit SPMI': 'Tim Mutu',
          'Jumlah Auditor': '4',
          Certified: '3',
          'Non Certified': '1',
          'Frekuensi Audit per Tahun': '2',
        },
        4,
        ctx,
        {},
      ).outcome,
    ).toBe('valid');
  });
});
