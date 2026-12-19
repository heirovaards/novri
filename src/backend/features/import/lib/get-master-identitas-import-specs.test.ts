import { describe, expect, it } from 'vitest';
import { refOptionTypeLabels, type RefOptionType } from '@shared/constants/ref-option-type-labels';
import { getMasterIdentitasImportSpecs } from './get-master-identitas-import-specs';
import type { TableImportContext, TableImportRefOption } from './table-import-spec.type';

function makeContext(): TableImportContext {
  const byType = {} as Record<RefOptionType, TableImportRefOption[]>;
  const labelMapByType = {} as Record<RefOptionType, Map<string, TableImportRefOption>>;
  for (const type of Object.keys(refOptionTypeLabels) as RefOptionType[]) {
    const opt = { id: `ref-${type}`, label: `Ref ${type}` };
    byType[type] = [opt];
    labelMapByType[type] = new Map([[opt.label.toLowerCase(), opt]]);
  }
  byType.jenis_mitra = [{ id: 'jm-1', label: 'Industri' }];
  labelMapByType.jenis_mitra = new Map([['industri', { id: 'jm-1', label: 'Industri' }]]);
  byType.peringkat_akreditasi = [{ id: 'pa-1', label: 'Unggul' }];
  labelMapByType.peringkat_akreditasi = new Map([['unggul', { id: 'pa-1', label: 'Unggul' }]]);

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
    mitra: {
      all: [{ id: 'm-1', nama: 'PT Existing' }],
      byNama: new Map([['pt existing', { id: 'm-1', nama: 'PT Existing' }]]),
    },
    mataKuliah: { all: [], byKode: new Map() },
    profilLulusan: { all: [], byKode: new Map() },
    cpl: {
      all: [{ id: 'cpl-1', kode: 'CPL-01', deskripsi: 'Desc' }],
      byKode: new Map([['cpl-01', { id: 'cpl-1', kode: 'CPL-01', deskripsi: 'Desc' }]]),
    },
    cpmk: { all: [], byKode: new Map(), byCplAndKode: new Map() },
    tridharma: { all: [], byKindAndJudul: new Map() },
  };
}

describe('getMasterIdentitasImportSpecs', () => {
  const specs = new Map(getMasterIdentitasImportSpecs().map((spec) => [spec.key, spec]));

  it('registers all 7 master specs and 3 identitas specs', () => {
    expect([...specs.keys()]).toEqual([
      'dosen',
      'mahasiswa',
      'mitra',
      'mata-kuliah',
      'profil-lulusan',
      'cpl',
      'cpmk',
      'identitas-pengusul',
      'upps-program',
      'tim-penyusun',
    ]);
  });

  it('validates mitra rows with default negara and duplicate detection', () => {
    const spec = specs.get('mitra')!;
    const ctx = makeContext();
    const state: Record<string, unknown> = { existingNames: new Set(['pt existing']), seenNames: new Set<string>() };

    const valid = spec.validateRow({ 'Nama Mitra': 'PT Baru', 'Jenis Mitra': 'Industri', Negara: '' }, 2, ctx, state);
    expect(valid.outcome).toBe('valid');
    expect(valid.data).toEqual({ nama: 'PT Baru', jenisId: 'jm-1', negara: 'Indonesia' });

    const dup = spec.validateRow({ 'Nama Mitra': 'PT Existing', 'Jenis Mitra': 'Industri', Negara: 'Indonesia' }, 3, ctx, state);
    expect(dup.outcome).toBe('duplicate');

    const badRef = spec.validateRow({ 'Nama Mitra': 'PT Lain', 'Jenis Mitra': 'Tidak Ada', Negara: '' }, 4, ctx, state);
    expect(badRef.outcome).toBe('error');
  });

  it('validates mata-kuliah SKS/semester bounds and pengampu NIDNs', () => {
    const spec = specs.get('mata-kuliah')!;
    const ctx = makeContext();
    const state: Record<string, unknown> = {};

    const valid = spec.validateRow(
      { 'Kode MK': 'SI101', 'Nama Mata Kuliah': 'Algoritma', SKS: '3', Semester: '1', 'NIDN Pengampu (Opsional)': '0310108001' },
      2,
      ctx,
      state,
    );
    expect(valid.outcome).toBe('valid');
    expect(valid.data).toMatchObject({ kode: 'SI101', sks: 3, semester: 1, pengampuDosenIds: ['dosen-1'] });

    const bad = spec.validateRow(
      { 'Kode MK': 'SI102', 'Nama Mata Kuliah': 'Skripsi', SKS: '12', Semester: '15', 'NIDN Pengampu (Opsional)': '999999' },
      3,
      ctx,
      state,
    );
    expect(bad.outcome).toBe('error');
    expect(bad.issues.length).toBe(3);
  });

  it('validates cpmk against existing CPL codes', () => {
    const spec = specs.get('cpmk')!;
    const ctx = makeContext();
    const state: Record<string, unknown> = {};

    expect(spec.validateRow({ 'Kode CPL': 'CPL-01', 'Kode CPMK': 'CPMK-1', Deskripsi: 'Mampu', Urutan: '1' }, 2, ctx, state).outcome).toBe('valid');
    expect(spec.validateRow({ 'Kode CPL': 'CPL-99', 'Kode CPMK': 'CPMK-2', Deskripsi: 'Mampu', Urutan: '' }, 3, ctx, state).outcome).toBe('error');
  });

  it('enforces single-row identitas-pengusul and single isSelf on upps-program', () => {
    const ctx = makeContext();
    const idSpec = specs.get('identitas-pengusul')!;
    const idState: Record<string, unknown> = { hasExisting: false, seenRow: false };

    const row1 = idSpec.validateRow(
      {
        'Perguruan Tinggi': 'Unika Atma Jaya',
        'Jenis Program': 'Sarjana',
        'E-Mail': 'si@atmajaya.ac.id',
        Website: 'https://atmajaya.ac.id',
        'Tanggal SK Pendirian PT': '1960-06-01',
        'Tahun Pertama Menerima Mahasiswa': '2018',
        'Peringkat Akreditasi': 'Unggul',
      },
      2,
      ctx,
      idState,
    );
    expect(row1.outcome).toBe('valid');
    const row2 = idSpec.validateRow({ 'Perguruan Tinggi': 'Kedua' }, 3, ctx, idState);
    expect(row2.outcome).toBe('error');

    const uppsSpec = specs.get('upps-program')!;
    const uppsState: Record<string, unknown> = { existingKeys: new Set<string>(), hasExistingSelf: false, seenKeys: new Set<string>(), seenSelf: false };
    expect(
      uppsSpec.validateRow(
        {
          'Jenis Program': 'Sarjana',
          'Nama Program Studi': 'Sistem Informasi',
          'Tanggal SK': '2023-08-01',
          'Tanggal Kadaluarsa': '2028-08-01',
          'Program Studi Ini (Y/N)': 'Y',
          'Jumlah Mahasiswa TS': '300',
        },
        2,
        ctx,
        uppsState,
      ).outcome,
    ).toBe('valid');
    expect(
      uppsSpec.validateRow(
        {
          'Jenis Program': 'Sarjana',
          'Nama Program Studi': 'Teknik Informatika',
          'Tanggal SK': '2023-08-01',
          'Tanggal Kadaluarsa': '2022-08-01',
          'Program Studi Ini (Y/N)': 'Y',
          'Jumlah Mahasiswa TS': '250',
        },
        3,
        ctx,
        uppsState,
      ).outcome,
    ).toBe('error');
  });

  it('links tim-penyusun dosenId when NIDN matches master dosen', () => {
    const spec = specs.get('tim-penyusun')!;
    const res = spec.validateRow(
      { Nama: '[Nama Anggota]', NIDN: '0310108001', Jabatan: 'Ketua', 'Tanggal Pengisian': '2026-01-10', 'Sudah Tanda Tangan (Y/N)': 'Y' },
      2,
      makeContext(),
      {},
    );
    expect(res.outcome).toBe('valid');
    expect(res.data).toMatchObject({ dosenId: 'dosen-1', sudahTandaTangan: true });
  });
});
