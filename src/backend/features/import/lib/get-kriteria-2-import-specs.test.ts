import { describe, expect, it } from 'vitest';
import { refOptionTypeLabels, type RefOptionType } from '@shared/constants/ref-option-type-labels';
import { getKriteria2ImportSpecs } from './get-kriteria-2-import-specs';
import type { TableImportContext, TableImportRefOption } from './table-import-spec.type';

function makeContext(): TableImportContext {
  const byType = {} as Record<RefOptionType, TableImportRefOption[]>;
  const labelMapByType = {} as Record<RefOptionType, Map<string, TableImportRefOption>>;
  for (const type of Object.keys(refOptionTypeLabels) as RefOptionType[]) {
    byType[type] = [];
    labelMapByType[type] = new Map();
  }
  byType.bentuk_pembelajaran = [{ id: 'bp-1', label: 'Magang / Praktik Kerja' }];
  labelMapByType.bentuk_pembelajaran = new Map([['magang / praktik kerja', { id: 'bp-1', label: 'Magang / Praktik Kerja' }]]);
  byType.sumber_rekognisi = [{ id: 'sr-1', label: 'BNSP' }];
  labelMapByType.sumber_rekognisi = new Map([['bnsp', { id: 'sr-1', label: 'BNSP' }]]);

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
    mataKuliah: {
      all: [{ id: 'mk-1', kode: 'SI101', nama: 'Pengantar SI', sks: 3, semester: 1 }],
      byKode: new Map([['si101', { id: 'mk-1', kode: 'SI101', nama: 'Pengantar SI', sks: 3, semester: 1 }]]),
    },
    profilLulusan: {
      all: [{ id: 'pl-1', kode: 'PL-01', deskripsi: 'Analis' }],
      byKode: new Map([['pl-01', { id: 'pl-1', kode: 'PL-01', deskripsi: 'Analis' }]]),
    },
    cpl: {
      all: [{ id: 'cpl-1', kode: 'CPL-01', deskripsi: 'CPL 1' }],
      byKode: new Map([['cpl-01', { id: 'cpl-1', kode: 'CPL-01', deskripsi: 'CPL 1' }]]),
    },
    cpmk: {
      all: [
        { id: 'cpmk-1', cplId: 'cpl-1', cplKode: 'CPL-01', kode: 'CPMK-01', deskripsi: 'A' },
        { id: 'cpmk-2', cplId: 'cpl-2', cplKode: 'CPL-02', kode: 'CPMK-01', deskripsi: 'B' },
      ],
      byKode: new Map([
        [
          'cpmk-01',
          [
            { id: 'cpmk-1', cplId: 'cpl-1', cplKode: 'CPL-01', kode: 'CPMK-01', deskripsi: 'A' },
            { id: 'cpmk-2', cplId: 'cpl-2', cplKode: 'CPL-02', kode: 'CPMK-01', deskripsi: 'B' },
          ],
        ],
      ]),
      byCplAndKode: new Map([
        ['cpl-01::cpmk-01', { id: 'cpmk-1', cplId: 'cpl-1', cplKode: 'CPL-01', kode: 'CPMK-01', deskripsi: 'A' }],
        ['cpl-02::cpmk-01', { id: 'cpmk-2', cplId: 'cpl-2', cplKode: 'CPL-02', kode: 'CPMK-01', deskripsi: 'B' }],
      ]),
    },
    tridharma: { all: [], byKindAndJudul: new Map() },
  };
}

describe('getKriteria2ImportSpecs', () => {
  const specs = new Map(getKriteria2ImportSpecs().map((spec) => [spec.key, spec]));

  it('covers all 11 Kriteria 2 tables including separate 2b4 and 2b5', () => {
    expect([...specs.keys()]).toEqual(['2a1', '2a2', '2a3', '2b1', '2b2', '2b3', '2b4', '2b5', '2b6', '2c', '2d']);
  });

  it('validates 2a1 year range TS-3..TS and rejects outside years', () => {
    const spec = specs.get('2a1')!;
    const ctx = makeContext();
    const state: Record<string, unknown> = {};

    expect(spec.validateRow({ 'Tahun Akademik': 'TS-3', 'Daya Tampung': '120', Pendaftar: '300' }, 2, ctx, state).outcome).toBe('valid');
    expect(spec.validateRow({ 'Tahun Akademik': '2025/2026', 'Daya Tampung': '120', Pendaftar: '340' }, 3, ctx, state).outcome).toBe('valid');
    expect(spec.validateRow({ 'Tahun Akademik': '2020/2021', 'Daya Tampung': '120' }, 4, ctx, state).outcome).toBe('error');
  });

  it('validates 2a2 asal mahasiswa enum labels and raw values', () => {
    const spec = specs.get('2a2')!;
    const ctx = makeContext();
    const state: Record<string, unknown> = {};

    const byLabel = spec.validateRow({ 'Asal Mahasiswa': 'Kota/Kab sama dengan PS', Rincian: 'Jakarta', 'Jumlah TS-2': '10', 'Jumlah TS-1': '12', 'Jumlah TS': '15' }, 2, ctx, state);
    expect(byLabel.outcome).toBe('valid');
    expect(byLabel.data).toMatchObject({ kategori: 'kota_sama', rincian: 'Jakarta' });

    const bad = spec.validateRow({ 'Asal Mahasiswa': 'Planet Mars', Rincian: '' }, 3, ctx, state);
    expect(bad.outcome).toBe('error');
  });

  it('requires Kode CPL on 2b3 when Kode CPMK is ambiguous across multiple CPLs', () => {
    const spec = specs.get('2b3')!;
    const ctx = makeContext();
    const state: Record<string, unknown> = {};

    const ambiguous = spec.validateRow({ 'Kode CPL': '', 'Kode CPMK': 'CPMK-01', 'Kode Mata Kuliah': 'SI101' }, 2, ctx, state);
    expect(ambiguous.outcome).toBe('error');

    const disambiguated = spec.validateRow({ 'Kode CPL': 'CPL-01', 'Kode CPMK': 'CPMK-01', 'Kode Mata Kuliah': 'SI101' }, 3, ctx, state);
    expect(disambiguated.outcome).toBe('valid');
    expect(disambiguated.data).toEqual({ cpmkId: 'cpmk-1', mataKuliahId: 'mk-1' });
  });

  it('validates 2b4 and 2b5 independently with TS-2..TS range', () => {
    const ctx = makeContext();
    const r2b4 = specs.get('2b4')!.validateRow(
      { 'Tahun Lulus': '2023/2024', 'Jumlah Lulusan': '80', 'Jumlah Terlacak': '70', 'Rata-rata Waktu Tunggu (Bulan)': '3.25' },
      2,
      ctx,
      {},
    );
    expect(r2b4.outcome).toBe('valid');
    expect(r2b4.data).toMatchObject({ academicYearId: 'y-2023', rataTungguBulan: '3.25' });

    const r2b5 = specs.get('2b5')!.validateRow(
      {
        'Tahun Lulus': 'TS-2',
        'Jumlah Lulusan': '80',
        'Jumlah Terlacak': '70',
        'Bidang Infokom': '55',
        'Bidang Non-Infokom': '15',
        'Lingkup Multinasional/Internasional': '10',
        'Lingkup Nasional': '55',
        'Lingkup Wirausaha': '5',
      },
      2,
      ctx,
      {},
    );
    expect(r2b5.outcome).toBe('valid');
    expect(r2b5.data).toMatchObject({ academicYearId: 'y-2023', infokom: 55, wirausaha: 5 });
  });

  it('validates 2b6 fixed kemampuan options and percentage bounds', () => {
    const spec = specs.get('2b6')!;
    const ctx = makeContext();
    const state: Record<string, unknown> = {};

    expect(
      spec.validateRow(
        {
          'Tahun Akademik': 'TS',
          'Jumlah Responden': '40',
          'Jenis Kemampuan': 'Kerjasama Tim',
          'Sangat Baik (%)': '60',
          'Baik (%)': '30',
          'Cukup (%)': '10',
          'Kurang (%)': '0',
          'Rencana Tindak Lanjut': 'Pertahankan',
        },
        2,
        ctx,
        state,
      ).outcome,
    ).toBe('valid');

    expect(
      spec.validateRow({ 'Tahun Akademik': 'TS', 'Jenis Kemampuan': 'Tidak Resmi', 'Sangat Baik (%)': '120' }, 3, ctx, state).outcome,
    ).toBe('error');
  });
});
