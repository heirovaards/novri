import { describe, expect, it } from 'vitest';
import { refOptionTypeLabels, type RefOptionType } from '@shared/constants/ref-option-type-labels';
import { getKriteria3ImportSpecs } from './get-kriteria-3-import-specs';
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
  byType.jenis_pengembangan_dtpr = [{ id: 'jpd-1', label: 'Tugas Belajar' }];
  labelMapByType.jenis_pengembangan_dtpr = new Map([['tugas belajar', { id: 'jpd-1', label: 'Tugas Belajar' }]]);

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
      all: [
        { id: 'dosen-1', nidn: '0310108001', nama: '[Nama Dosen 1]', isDtprTs: true },
        { id: 'dosen-2', nidn: '0310108002', nama: '[Nama Dosen 2]', isDtprTs: true },
      ],
      byNidn: new Map([
        ['0310108001', { id: 'dosen-1', nidn: '0310108001', nama: '[Nama Dosen 1]', isDtprTs: true }],
        ['0310108002', { id: 'dosen-2', nidn: '0310108002', nama: '[Nama Dosen 2]', isDtprTs: true }],
      ]),
      byNama: new Map(),
    },
    mahasiswa: {
      all: [{ id: 'mhs-1', nim: '202310001', nama: '[Nama Mahasiswa 1]' }],
      byNim: new Map([['202310001', { id: 'mhs-1', nim: '202310001', nama: '[Nama Mahasiswa 1]' }]]),
    },
    mitra: {
      all: [{ id: 'mitra-1', nama: 'PT Teknologi Nusantara' }],
      byNama: new Map([['pt teknologi nusantara', { id: 'mitra-1', nama: 'PT Teknologi Nusantara' }]]),
    },
    mataKuliah: { all: [], byKode: new Map() },
    profilLulusan: { all: [], byKode: new Map() },
    cpl: { all: [], byKode: new Map() },
    cpmk: { all: [], byKode: new Map(), byCplAndKode: new Map() },
    tridharma: {
      all: [{ id: 'tridharma-1', kind: 'penelitian', judul: 'Riset Kecerdasan Buatan', ketuaDosenId: 'dosen-1' }],
      byKindAndJudul: new Map([['penelitian::riset kecerdasan buatan', { id: 'tridharma-1', kind: 'penelitian', judul: 'Riset Kecerdasan Buatan', ketuaDosenId: 'dosen-1' }]]),
    },
  };
}

describe('getKriteria3ImportSpecs', () => {
  const specs = new Map(getKriteria3ImportSpecs().map((spec) => [spec.key, spec]));

  it('covers all 6 Kriteria 3 tables', () => {
    expect([...specs.keys()]).toEqual(['3a1', '3a2', '3a3', '3c1', '3c2', '3c3']);
  });

  it('validates 3a1 prasarana enums and rejects intra-file duplicates', () => {
    const spec = specs.get('3a1')!;
    const ctx = makeContext();
    const state: Record<string, unknown> = { existingKeys: new Set<string>(), seenKeys: new Set<string>() };

    const valid = spec.validateRow(
      { 'Nama Prasarana': 'Lab RPL', 'Daya Tampung': '30', 'Luas Ruang (m2)': '96', Kepemilikan: 'M', Lisensi: 'L', Perangkat: 'PC, server' },
      2,
      ctx,
      state,
    );
    expect(valid.outcome).toBe('valid');
    expect(valid.data).toEqual({ nama: 'Lab RPL', dayaTampung: 30, luasM2: '96.00', kepemilikan: 'M', lisensi: 'L', perangkat: 'PC, server' });

    const duplicate = spec.validateRow(
      { 'Nama Prasarana': 'lab rpl', 'Daya Tampung': '10', 'Luas Ruang (m2)': '10', Kepemilikan: 'W', Lisensi: 'P', Perangkat: 'x' },
      3,
      ctx,
      state,
    );
    expect(duplicate.outcome).toBe('error');

    const badEnum = spec.validateRow(
      { 'Nama Prasarana': 'Lab Lain', 'Daya Tampung': '10', 'Luas Ruang (m2)': '10', Kepemilikan: 'X', Lisensi: 'L', Perangkat: 'x' },
      4,
      ctx,
      state,
    );
    expect(badEnum.outcome).toBe('error');
  });

  it('validates 3a2 Ketua/Anggota NIDN resolution and the at-least-one-funding-year rule', () => {
    const spec = specs.get('3a2')!;
    const ctx = makeContext();

    const noFunding = spec.validateRow(
      {
        'Judul Penelitian': 'Riset Baru',
        'NIDN Ketua': '0310108001',
        'NIDN Anggota (Opsional)': '',
        'NIM Mahasiswa Terlibat (Opsional)': '',
        'Jenis Hibah Penelitian': 'Hibah Internal PT',
        Sumber: 'L',
        'Durasi (Tahun)': '1',
        'Pendanaan TS-2 (Rp)': '',
        'Pendanaan TS-1 (Rp)': '',
        'Pendanaan TS (Rp)': '',
      },
      2,
      ctx,
      {},
    );
    expect(noFunding.outcome).toBe('error');

    const ketuaAsAnggota = spec.validateRow(
      {
        'Judul Penelitian': 'Riset Baru',
        'NIDN Ketua': '0310108001',
        'NIDN Anggota (Opsional)': '0310108001',
        'NIM Mahasiswa Terlibat (Opsional)': '',
        'Jenis Hibah Penelitian': 'Hibah Internal PT',
        Sumber: 'L',
        'Durasi (Tahun)': '1',
        'Pendanaan TS-2 (Rp)': '',
        'Pendanaan TS-1 (Rp)': '',
        'Pendanaan TS (Rp)': '100000000',
      },
      3,
      ctx,
      {},
    );
    expect(ketuaAsAnggota.outcome).toBe('error');

    const valid = spec.validateRow(
      {
        'Judul Penelitian': 'Riset Baru',
        'NIDN Ketua': '0310108001',
        'NIDN Anggota (Opsional)': '0310108002; 0310108002',
        'NIM Mahasiswa Terlibat (Opsional)': '202310001',
        'Jenis Hibah Penelitian': 'Hibah Internal PT',
        Sumber: 'N',
        'Durasi (Tahun)': '2',
        'Pendanaan TS-2 (Rp)': '',
        'Pendanaan TS-1 (Rp)': '50.000.000',
        'Pendanaan TS (Rp)': '60000000',
      },
      4,
      ctx,
      {},
    );
    expect(valid.outcome).toBe('valid');
    expect(valid.data).toMatchObject({
      ketuaDosenId: 'dosen-1',
      anggotaDosenIds: ['dosen-2'],
      mahasiswaIds: ['mhs-1'],
      jenisHibahId: 'hibah-1',
      sumberLingkup: 'N',
      durasiTahun: 2,
      amountTs2: null,
      amountTs1: 50000000,
      amountTs: 60000000,
    });
  });

  it('validates 3c1 kerjasama Mitra resolution and optional Penanggung Jawab', () => {
    const spec = specs.get('3c1')!;
    const ctx = makeContext();

    const unknownMitra = spec.validateRow(
      { 'Judul Kerjasama': 'KS A', 'Mitra Kerja Sama': 'Mitra Tidak Ada', 'NIDN Penanggung Jawab (Opsional)': '', Sumber: 'L', 'Durasi (Tahun)': '1', 'Pendanaan TS (Rp)': '1000' },
      2,
      ctx,
      {},
    );
    expect(unknownMitra.outcome).toBe('error');

    const prodiOwned = spec.validateRow(
      { 'Judul Kerjasama': 'KS B', 'Mitra Kerja Sama': 'PT Teknologi Nusantara', 'NIDN Penanggung Jawab (Opsional)': '', Sumber: 'I', 'Durasi (Tahun)': '3', 'Pendanaan TS (Rp)': '5000000' },
      3,
      ctx,
      {},
    );
    expect(prodiOwned.outcome).toBe('valid');
    expect(prodiOwned.data).toMatchObject({ mitraId: 'mitra-1', penanggungDosenId: null });
  });

  it('validates 3c2 publikasi with optional Penelitian terkait link', () => {
    const spec = specs.get('3c2')!;
    const ctx = makeContext();

    const notFound = spec.validateRow(
      {
        'NIDN DTPR': '0310108001',
        'Judul Publikasi': 'Paper A',
        'Jenis Publikasi': 'S3',
        'Tahun Terbit': 'TS',
        'Judul Penelitian Terkait (Opsional)': 'Judul Tidak Ada',
        'URL / DOI (Opsional)': '',
      },
      2,
      ctx,
      {},
    );
    expect(notFound.outcome).toBe('error');

    const linked = spec.validateRow(
      {
        'NIDN DTPR': '0310108001',
        'Judul Publikasi': 'Paper B',
        'Jenis Publikasi': 'ib',
        'Tahun Terbit': 'TS',
        'Judul Penelitian Terkait (Opsional)': 'Riset Kecerdasan Buatan',
        'URL / DOI (Opsional)': '',
      },
      3,
      ctx,
      {},
    );
    expect(linked.outcome).toBe('valid');
    expect(linked.data).toMatchObject({ dosenId: 'dosen-1', jenis: 'IB', tridharmaId: 'tridharma-1' });
  });
});
