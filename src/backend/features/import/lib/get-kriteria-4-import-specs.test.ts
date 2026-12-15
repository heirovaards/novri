import { describe, expect, it } from 'vitest';
import { refOptionTypeLabels, type RefOptionType } from '@shared/constants/ref-option-type-labels';
import { getKriteria4ImportSpecs } from './get-kriteria-4-import-specs';
import type { TableImportContext, TableImportRefOption } from './table-import-spec.type';

function makeContext(): TableImportContext {
  const byType = {} as Record<RefOptionType, TableImportRefOption[]>;
  const labelMapByType = {} as Record<RefOptionType, Map<string, TableImportRefOption>>;
  for (const type of Object.keys(refOptionTypeLabels) as RefOptionType[]) {
    byType[type] = [];
    labelMapByType[type] = new Map();
  }
  byType.jenis_hibah = [{ id: 'hibah-1', label: 'Hibah Internal PT' }];
  labelMapByType.jenis_hibah = new Map([['hibah internal pt', { id: 'hibah-1', label: 'Hibah Internal PT' }]]);
  byType.jenis_hki = [{ id: 'hki-1', label: 'Hak Cipta' }];
  labelMapByType.jenis_hki = new Map([['hak cipta', { id: 'hki-1', label: 'Hak Cipta' }]]);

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
      all: [{ id: 'mitra-1', nama: 'PT Teknologi Nusantara' }],
      byNama: new Map([['pt teknologi nusantara', { id: 'mitra-1', nama: 'PT Teknologi Nusantara' }]]),
    },
    mataKuliah: { all: [], byKode: new Map() },
    profilLulusan: { all: [], byKode: new Map() },
    cpl: { all: [], byKode: new Map() },
    cpmk: { all: [], byKode: new Map(), byCplAndKode: new Map() },
    tridharma: {
      all: [{ id: 'tridharma-pkm-1', kind: 'pkm', judul: 'Pelatihan Digital UMKM', ketuaDosenId: 'dosen-1' }],
      byKindAndJudul: new Map([['pkm::pelatihan digital umkm', { id: 'tridharma-pkm-1', kind: 'pkm', judul: 'Pelatihan Digital UMKM', ketuaDosenId: 'dosen-1' }]]),
    },
  };
}

describe('getKriteria4ImportSpecs', () => {
  const specs = new Map(getKriteria4ImportSpecs().map((spec) => [spec.key, spec]));

  it('covers all 5 Kriteria 4 tables', () => {
    expect([...specs.keys()]).toEqual(['4a1', '4a2', '4c1', '4c2', '4c3']);
  });

  it('validates 4a2 PkM funding-year requirement', () => {
    const spec = specs.get('4a2')!;
    const ctx = makeContext();

    const valid = spec.validateRow(
      {
        'Judul PkM': 'PkM Baru',
        'NIDN Ketua': '0310108001',
        'NIDN Anggota (Opsional)': '',
        'NIM Mahasiswa Terlibat (Opsional)': '',
        'Jenis Hibah PkM': 'Hibah Internal PT',
        'Sumber Dana': 'L',
        'Durasi (Tahun)': '1',
        'Pendanaan TS-2 (Rp)': '0',
        'Pendanaan TS-1 (Rp)': '',
        'Pendanaan TS (Rp)': '',
      },
      2,
      ctx,
      {},
    );
    expect(valid.outcome).toBe('valid');
    expect(valid.data).toMatchObject({ ketuaDosenId: 'dosen-1', sumberLingkup: 'L', amountTs2: 0 });
  });

  it('resolves 4c2 Diseminasi required PkM link and derives owner from the PkM Ketua', () => {
    const spec = specs.get('4c2')!;
    const ctx = makeContext();

    const missingPkm = spec.validateRow({ 'Judul PkM': 'PkM Tidak Ada', 'Diseminasi Hasil PkM': 'L', 'Tahun Akademik': 'TS', 'Bentuk Diseminasi (Opsional)': '' }, 2, ctx, {});
    expect(missingPkm.outcome).toBe('error');

    const valid = spec.validateRow(
      { 'Judul PkM': 'Pelatihan Digital UMKM', 'Diseminasi Hasil PkM': 'n', 'Tahun Akademik': 'TS', 'Bentuk Diseminasi (Opsional)': 'Seminar nasional' },
      3,
      ctx,
      {},
    );
    expect(valid.outcome).toBe('valid');
    expect(valid.data).toEqual({ tridharmaId: 'tridharma-pkm-1', ownerDosenId: 'dosen-1', lingkup: 'N', academicYearId: 'y-2025', bentuk: 'Seminar nasional' });
  });

  it('rejects 4c3 HKI PkM with an out-of-range Tahun Perolehan', () => {
    const spec = specs.get('4c3')!;
    const ctx = makeContext();

    const outOfRange = spec.validateRow(
      { Judul: 'HKI X', 'Jenis HKI': 'Hak Cipta', 'NIDN DTPR': '0310108001', 'Tahun Perolehan': 'TS-3', 'Judul PkM Terkait (Opsional)': '' },
      2,
      ctx,
      {},
    );
    expect(outOfRange.outcome).toBe('error');

    const valid = spec.validateRow(
      { Judul: 'HKI X', 'Jenis HKI': 'Hak Cipta', 'NIDN DTPR': '0310108001', 'Tahun Perolehan': 'TS', 'Judul PkM Terkait (Opsional)': '' },
      3,
      ctx,
      {},
    );
    expect(valid.outcome).toBe('valid');
  });
});
