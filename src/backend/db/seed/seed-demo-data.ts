import { createHash } from 'node:crypto';
import { and, eq, inArray } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { kemampuanLulusanOptions } from '@shared/constants/kemampuan-lulusan-options';
import type { EntityType } from '@shared/types/entity-type.type';
import { getStorage } from '../../storage/get-storage';
import { prodiTable } from '../tables/prodi.table';
import { academicYearTable } from '../tables/academic-year.table';
import { refOptionTable } from '../tables/ref-option.table';
import { dosenTable } from '../tables/dosen.table';
import { dosenYearTable } from '../tables/dosen-year.table';
import { mahasiswaTable } from '../tables/mahasiswa.table';
import { mitraTable } from '../tables/mitra.table';
import { mataKuliahTable } from '../tables/mata-kuliah.table';
import { mkDosenTable } from '../tables/mk-dosen.table';
import { profilLulusanTable } from '../tables/profil-lulusan.table';
import { cplTable } from '../tables/cpl.table';
import { cpmkTable } from '../tables/cpmk.table';
import { userDosenTable } from '../tables/user-dosen.table';
import { lkpsPeriodTable } from '../tables/lkps-period.table';
import { identitasPengusulTable } from '../tables/identitas-pengusul.table';
import { uppsProgramTable } from '../tables/upps-program.table';
import { timPenyusunTable } from '../tables/tim-penyusun.table';
import { pimpinanUnitTable } from '../tables/pimpinan-unit.table';
import { danaTable } from '../tables/dana.table';
import { danaTahunTable } from '../tables/dana-tahun.table';
import { ewmpTable } from '../tables/ewmp.table';
import { tendikKualifikasiTable } from '../tables/tendik-kualifikasi.table';
import { spmiUnitTable } from '../tables/spmi-unit.table';
import { mhsDataTable } from '../tables/mhs-data.table';
import { mhsAsalTable } from '../tables/mhs-asal.table';
import { mhsAsalTahunTable } from '../tables/mhs-asal-tahun.table';
import { mhsKondisiTable } from '../tables/mhs-kondisi.table';
import { mkPlTable } from '../tables/mk-pl.table';
import { cplPlTable } from '../tables/cpl-pl.table';
import { cpmkMkTable } from '../tables/cpmk-mk.table';
import { kurikulumPemetaanTable } from '../tables/kurikulum-pemetaan.table';
import { lulusanTable } from '../tables/lulusan.table';
import { kepuasanSurveyTable } from '../tables/kepuasan-survey.table';
import { kepuasanItemTable } from '../tables/kepuasan-item.table';
import { fleksibilitasTable } from '../tables/fleksibilitas.table';
import { fleksibilitasTahunTable } from '../tables/fleksibilitas-tahun.table';
import { rekognisiTable } from '../tables/rekognisi.table';
import { rekognisiTahunTable } from '../tables/rekognisi-tahun.table';
import { prasaranaTable } from '../tables/prasarana.table';
import { tridharmaTable } from '../tables/tridharma.table';
import { tridharmaDosenTable } from '../tables/tridharma-dosen.table';
import { tridharmaMahasiswaTable } from '../tables/tridharma-mahasiswa.table';
import { tridharmaDanaTable } from '../tables/tridharma-dana.table';
import { pengembanganDtprTable } from '../tables/pengembangan-dtpr.table';
import { kerjasamaTable } from '../tables/kerjasama.table';
import { kerjasamaDanaTable } from '../tables/kerjasama-dana.table';
import { publikasiTable } from '../tables/publikasi.table';
import { hkiTable } from '../tables/hki.table';
import { diseminasiTable } from '../tables/diseminasi.table';
import { tataKelolaTable } from '../tables/tata-kelola.table';
import { visiMisiTable } from '../tables/visi-misi.table';
import { fileTable } from '../tables/file.table';
import { evidenceLinkTable } from '../tables/evidence-link.table';
import { periodAttachmentTable } from '../tables/period-attachment.table';
import { user } from '../auth-schema';

const DOSEN_SEED = [
  { nidn: '1000000001', nama: '[Nama Dosen 1]', pendidikanTerakhir: 'S3', jabatanFungsional: 'Lektor Kepala', jabatanStrukturalLabel: 'Sekretaris Jurusan/Kepala Lab/Ketua PS' },
  { nidn: '1000000002', nama: '[Nama Dosen 2]', pendidikanTerakhir: 'S3', jabatanFungsional: 'Lektor', jabatanStrukturalLabel: null },
  { nidn: '1000000003', nama: '[Nama Dosen 3]', pendidikanTerakhir: 'S2', jabatanFungsional: 'Asisten Ahli', jabatanStrukturalLabel: null },
  { nidn: '1000000004', nama: '[Nama Dosen 4]', pendidikanTerakhir: 'S2', jabatanFungsional: 'Lektor', jabatanStrukturalLabel: null },
  { nidn: '1000000005', nama: '[Nama Dosen 5]', pendidikanTerakhir: 'S3', jabatanFungsional: 'Guru Besar', jabatanStrukturalLabel: null },
];

const MITRA_SEED = [
  { nama: '[Nama Mitra 1]', jenisLabel: 'Perguruan Tinggi' },
  { nama: '[Nama Mitra 2]', jenisLabel: 'Industri' },
  { nama: '[Nama Mitra 3]', jenisLabel: 'Pemerintah' },
];

/**
 * PRD §8.1 names these four values; everything else it marks required is a `[placeholder]`, per
 * CLAUDE.md §7.10 — demo data never invents a real institution's details.
 */
const IDENTITAS_SEED = {
  perguruanTinggi: 'Universitas Katolik Indonesia Atma Jaya',
  upps: 'Fakultas Biosains, Teknologi, dan Inovasi',
  jenisProgram: 'Sarjana',
  namaPs: 'Sistem Informasi',
  alamat: '[Alamat Program Studi]',
  telepon: '[Nomor Telepon]',
  // Placeholders still have to parse: these two fields are format-validated, so brackets would
  // make the seeded record unsubmittable. `.local` is reserved and cannot be a real address.
  email: 'prodi.si@placeholder.local',
  website: 'https://placeholder.local',
  skPtNomor: '[Nomor SK Pendirian PT]',
  skPtPejabat: '[Pejabat Penandatangan SK Pendirian PT]',
  skPsNomor: '[Nomor SK Pembukaan PS]',
  skPsPejabat: '[Pejabat Penandatangan SK Pembukaan PS]',
  skAkreditasiNomor: '[Nomor SK BAN-PT / LAM]',
};

const TIM_PENYUSUN_SEED = [
  { dosenIndex: 0, jabatan: 'Ketua Tim' },
  { dosenIndex: 1, jabatan: 'Anggota' },
];

const MATA_KULIAH_SEED = [
  { kode: 'MK001', nama: '[Mata Kuliah 1]', sks: 3, semester: 1 },
  { kode: 'MK002', nama: '[Mata Kuliah 2]', sks: 3, semester: 1 },
  { kode: 'MK003', nama: '[Mata Kuliah 3]', sks: 4, semester: 2 },
  { kode: 'MK004', nama: '[Mata Kuliah 4]', sks: 2, semester: 2 },
  { kode: 'MK005', nama: '[Mata Kuliah 5]', sks: 3, semester: 3 },
  { kode: 'MK006', nama: '[Mata Kuliah 6]', sks: 3, semester: 3 },
  { kode: 'MK007', nama: '[Mata Kuliah 7]', sks: 4, semester: 4 },
  { kode: 'MK008', nama: '[Mata Kuliah 8]', sks: 2, semester: 4 },
];

const PROFIL_LULUSAN_SEED = [
  { kode: 'PL 1', deskripsi: '[Deskripsi Profil Lulusan 1]' },
  { kode: 'PL 2', deskripsi: '[Deskripsi Profil Lulusan 2]' },
  { kode: 'PL 3', deskripsi: '[Deskripsi Profil Lulusan 3]' },
];

const CPL_SEED = [
  { kode: 'CPL 01', deskripsi: '[Deskripsi CPL 1]' },
  { kode: 'CPL 02', deskripsi: '[Deskripsi CPL 2]' },
  { kode: 'CPL 03', deskripsi: '[Deskripsi CPL 3]' },
  { kode: 'CPL 04', deskripsi: '[Deskripsi CPL 4]' },
];

/**
 * Phase 10's curriculum mappings (PRD §8.14–§8.16), keyed by the 0-based index into
 * `MATA_KULIAH_SEED`/`PROFIL_LULUSAN_SEED`/`CPL_SEED` rather than by kode: the demo instrument
 * values are placeholders, so the index is the only stable handle. `MATA_KULIAH_SEED[7]` (MK008)
 * is deliberately left out of both `MK_PL_SEED` and `CPMK_MK_SEED` — the one Mata Kuliah the
 * phase file asks to leave wholly unmapped, so V-23 has something to warn about.
 */
const MK_PL_SEED: Record<number, number[]> = {
  0: [0],
  1: [0, 1],
  2: [2],
  3: [1],
  4: [1, 2],
  5: [0],
  6: [2],
};

const CPL_PL_SEED: Record<number, number[]> = {
  0: [0],
  1: [0, 1],
  2: [1, 2],
  3: [2],
};

/** Keyed by CPL index, one Mata Kuliah-index array per of its two CPMK (sort 0 and 1). */
const CPMK_MK_SEED: Record<number, number[][]> = {
  0: [[0], [1]],
  1: [[1, 2], [2]],
  2: [[3], [4, 5]],
  3: [[5], [6]],
};

const USER_DOSEN_LINKS = [
  { email: 'kaprodi@lkps.local', dosenIndex: 0 },
  { email: 'dtpr1@lkps.local', dosenIndex: 1 },
  { email: 'dosen1@lkps.local', dosenIndex: 2 },
];

/** Phase 08's seed rows (PRD §8.5–§8.10): the workflow actors behind their varied statuses. */
const WORKFLOW_ACTOR_EMAILS = ['kaprodi@lkps.local', 'admin.prodi@lkps.local'] as const;

const PIMPINAN_UNIT_SEED = [
  {
    unitKerja: 'Program Studi',
    namaKetua: '[Nama Ketua Program Studi]',
    periodeJabatan: '2023–2027',
    pendidikanTerakhir: 'S3',
    jabatanFungsional: 'Lektor Kepala',
    tupoksi: '[Uraian tugas pokok dan fungsi Ketua Program Studi]',
  },
  {
    unitKerja: 'Unit Penjaminan Mutu',
    namaKetua: '[Nama Ketua Unit Penjaminan Mutu]',
    periodeJabatan: '2023–2027',
    pendidikanTerakhir: 'S3',
    jabatanFungsional: 'Lektor',
    tupoksi: '[Uraian tugas pokok dan fungsi Ketua Unit Penjaminan Mutu]',
  },
];

/**
 * Phase 09's seed rows (PRD §8.11): Data Mahasiswa for TS-2, TS-1, TS, all verified. TS-3 is
 * left with no row at all, on purpose (PRD §10's "source missing" hint and `kriteria-2-mahasiswa
 * .spec.ts` both need a genuinely empty year to exercise). `startYearOffset` is relative to TS
 * (0 = TS, -1 = TS-1, -2 = TS-2) rather than naming a literal year, so the seed does not drift
 * when the active period's TS year changes.
 */
const MHS_DATA_SEED = [
  {
    startYearOffset: -2,
    dayaTampung: 90,
    pendaftar: 70,
    pendaftarAfirmasi: 4,
    pendaftarKk: 2,
    baruRegDiterima: 50,
    baruRegAfirmasi: 3,
    baruRegKk: 1,
    baruRplDiterima: 4,
    baruRplAfirmasi: 0,
    baruRplKk: 0,
    aktifRegDiterima: 45,
    aktifRegAfirmasi: 3,
    aktifRegKk: 1,
    aktifRplDiterima: 3,
    aktifRplAfirmasi: 0,
    aktifRplKk: 0,
  },
  {
    startYearOffset: -1,
    dayaTampung: 95,
    pendaftar: 75,
    pendaftarAfirmasi: 4,
    pendaftarKk: 2,
    baruRegDiterima: 55,
    baruRegAfirmasi: 3,
    baruRegKk: 1,
    baruRplDiterima: 4,
    baruRplAfirmasi: 0,
    baruRplKk: 0,
    aktifRegDiterima: 50,
    aktifRegAfirmasi: 3,
    aktifRegKk: 1,
    aktifRplDiterima: 4,
    aktifRplAfirmasi: 0,
    aktifRplKk: 0,
  },
  {
    startYearOffset: 0,
    dayaTampung: 100,
    pendaftar: 80,
    pendaftarAfirmasi: 5,
    pendaftarKk: 2,
    baruRegDiterima: 60,
    baruRegAfirmasi: 4,
    baruRegKk: 1,
    baruRplDiterima: 5,
    baruRplAfirmasi: 0,
    baruRplKk: 0,
    aktifRegDiterima: 55,
    aktifRegAfirmasi: 4,
    aktifRegKk: 1,
    aktifRplDiterima: 4,
    aktifRplAfirmasi: 0,
    aktifRplKk: 0,
  },
];

/** 2.A.2 Keragaman Asal Mahasiswa — 2 rows, both verified, one with a Rincian. */
const MHS_ASAL_SEED = [
  { kategori: 'kota_sama' as const, rincian: null, jumlah: { '-2': 30, '-1': 35, '0': 40 } },
  { kategori: 'kota_lain' as const, rincian: '[Nama Kota]', jumlah: { '-2': 20, '-1': 18, '0': 22 } },
];

/**
 * Data Lulusan (2.B.4/2.B.5, phase 11) — TS-2 and TS-1 verified, TS deliberately left with no row
 * (same "one genuine gap" pattern as 2.A.1's TS-3, so an E2E spec can fill it). Every row satisfies
 * V-14's three containment checks: `jumlahTerlacak <= jumlahLulusan`;
 * `infokom + nonInfokom <= jumlahTerlacak`; `multinasional + nasional + wirausaha <= jumlahTerlacak`.
 */
const LULUSAN_SEED = [
  { startYearOffset: -2, jumlahLulusan: 40, jumlahTerlacak: 35, rataTungguBulan: '4.50', infokom: 20, nonInfokom: 10, multinasional: 5, nasional: 25, wirausaha: 5 },
  { startYearOffset: -1, jumlahLulusan: 45, jumlahTerlacak: 38, rataTungguBulan: '4.00', infokom: 22, nonInfokom: 12, multinasional: 6, nasional: 27, wirausaha: 5 },
];

/**
 * 2.C Fleksibilitas Dalam Proses Pembelajaran — 2 entries, one reference pick and one "Lainnya",
 * both verified. Year amounts stay well under Total Mahasiswa Aktif for every year
 * (52 / 58 / 64, from `MHS_DATA_SEED`'s aktif fields) so V-16 passes.
 */
const FLEKSIBILITAS_SEED = [
  { bentukLabel: 'Micro-credensial' as string | null, labelCustom: null as string | null, jumlah: { '-2': 10, '-1': 12, '0': 15 } },
  { bentukLabel: null as string | null, labelCustom: 'Pembelajaran Terbalik (Flipped Classroom)' as string | null, jumlah: { '-2': 5, '-1': 6, '0': 8 } },
];

/** 2.D Rekognisi dan Apresiasi Kompetensi Lulusan — 1 entry, verified, a reference pick. */
const REKOGNISI_SEED = [{ sumberLabel: 'Masyarakat', jenisPengakuan: 'Penghargaan Karya Inovatif Mahasiswa', jumlah: { '-2': 2, '-1': 3, '0': 4 } }];

/** 1.A.3 Penggunaan Dana UPPS/PS — 3 rows in mixed statuses (verified, submitted, draft). */
const PENGGUNAAN_DANA_SEED = [
  { kategoriLabel: 'Pendidikan', status: 'verified' as const, amounts: { '-2': 320_000_000, '-1': 360_000_000, '0': 410_000_000 } },
  { kategoriLabel: 'Penelitian', status: 'submitted' as const, amounts: { '-2': 85_000_000, '-1': 110_000_000, '0': 135_000_000 } },
  { kategoriLabel: 'Pengembangan SDM', status: 'draft' as const, amounts: null },
];

/** 1.A.5 Kualifikasi Tenaga Kependidikan (TS) — 3 rows in mixed statuses. */
const TENDIK_SEED = [
  { jenisLabel: 'Pustakawan', nS3: 0, nS2: 1, nS1: 2, nD4: 0, nD3: 1, nD2: 0, nD1: 0, nSma: 0, unitKerja: '[Unit Perpustakaan]', status: 'verified' as const },
  { jenisLabel: 'Laboran/Teknisi', nS3: 0, nS2: 0, nS1: 2, nD4: 0, nD3: 2, nD2: 0, nD1: 0, nSma: 0, unitKerja: '[Unit Laboratorium FBTI]', status: 'submitted' as const },
  { jenisLabel: 'Administrasi', nS3: 0, nS2: 0, nS1: 3, nD4: 0, nD3: 1, nD2: 0, nD1: 0, nSma: 1, unitKerja: '[Sekretariat Prodi SI]', status: 'draft' as const },
];

/**
 * 2.A.3 Kondisi Jumlah Mahasiswa (cohorts TS-2..TS) — mixed statuses so each workflow stage is
 * visible on the year cards. Totals satisfy V-13 against `MHS_DATA_SEED`'s Mahasiswa Baru
 * (58 / 63 / 70), and no individual count equals 58/63/70 so `kriteria-2-mahasiswa.spec.ts`'s
 * exact-text checks on the derived Mahasiswa Baru numbers remain unique.
 */
const MHS_KONDISI_SEED = [
  { startYearOffset: -2, aktifTs: 46, lulusTs: 8, doTs: 2, status: 'verified' as const },
  { startYearOffset: -1, aktifTs: 55, lulusTs: 4, doTs: 1, status: 'submitted' as const },
  { startYearOffset: 0, aktifTs: 66, lulusTs: 0, doTs: 1, status: 'draft' as const },
];

/** 2.B.6 Kepuasan Pengguna Lulusan (TS) — verified singleton with all 7 rows summing to 100% (V-15). */
const KEPUASAN_ITEMS_SEED: readonly {
  kemampuan: (typeof kemampuanLulusanOptions)[number];
  pctSangatBaik: string;
  pctBaik: string;
  pctCukup: string;
  pctKurang: string;
  rencanaTindakLanjut: string;
}[] = [
  { kemampuan: kemampuanLulusanOptions[0], pctSangatBaik: '50.00', pctBaik: '38.00', pctCukup: '10.00', pctKurang: '2.00', rencanaTindakLanjut: '[Rencana tindak lanjut kerjasama tim]' },
  { kemampuan: kemampuanLulusanOptions[1], pctSangatBaik: '45.00', pctBaik: '40.00', pctCukup: '12.00', pctKurang: '3.00', rencanaTindakLanjut: '[Rencana tindak lanjut keahlian bidang prodi]' },
  { kemampuan: kemampuanLulusanOptions[2], pctSangatBaik: '35.00', pctBaik: '45.00', pctCukup: '15.00', pctKurang: '5.00', rencanaTindakLanjut: '[Rencana tindak lanjut bahasa asing]' },
  { kemampuan: kemampuanLulusanOptions[3], pctSangatBaik: '48.00', pctBaik: '40.00', pctCukup: '10.00', pctKurang: '2.00', rencanaTindakLanjut: '[Rencana tindak lanjut kemampuan berkomunikasi]' },
  { kemampuan: kemampuanLulusanOptions[4], pctSangatBaik: '44.00', pctBaik: '42.00', pctCukup: '11.00', pctKurang: '3.00', rencanaTindakLanjut: '[Rencana tindak lanjut pengembangan diri]' },
  { kemampuan: kemampuanLulusanOptions[5], pctSangatBaik: '40.00', pctBaik: '44.00', pctCukup: '13.00', pctKurang: '3.00', rencanaTindakLanjut: '[Rencana tindak lanjut kepemimpinan]' },
  { kemampuan: kemampuanLulusanOptions[6], pctSangatBaik: '55.00', pctBaik: '35.00', pctCukup: '8.00', pctKurang: '2.00', rencanaTindakLanjut: '[Rencana tindak lanjut etos kerja]' },
];

/** Minimal valid placeholder blobs written via the storage adapter so `/bukti`, downloads, and ZIP exports work out of the box. */
const DEMO_EVIDENCE_PDF_BYTES = Buffer.from(
  '%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n3 0 obj << /Type /Page /MediaBox [0 0 612 792] /Parent 2 0 R >> endobj\n% LKPS demo evidence placeholder\ntrailer << /Root 1 0 R >>\n%%EOF\n',
  'utf8',
);
const DEMO_UNLINKED_PDF_BYTES = Buffer.from(
  '%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n3 0 obj << /Type /Page /MediaBox [0 0 612 792] /Parent 2 0 R >> endobj\n% LKPS demo unlinked evidence placeholder\ntrailer << /Root 1 0 R >>\n%%EOF\n',
  'utf8',
);
const DEMO_ORG_CHART_PNG_BYTES = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

/** 3.A.1 / 4.A.1 / 5.2 Sarana dan Prasarana — covers Penelitian, PkM, and Pendidikan views. */
const PRASARANA_SEED = [
  { nama: '[Nama Prasarana Penelitian 1]', dayaTampung: 30, luasM2: '120.00', kepemilikan: 'M' as const, lisensi: 'L' as const, perangkat: '[Daftar Perangkat 1]', usePenelitian: true, usePkm: false, usePendidikan: false },
  { nama: '[Nama Prasarana Penelitian 2]', dayaTampung: 20, luasM2: '80.00', kepemilikan: 'M' as const, lisensi: 'L' as const, perangkat: '[Daftar Perangkat 2]', usePenelitian: true, usePkm: false, usePendidikan: true },
  { nama: '[Nama Prasarana PkM 1]', dayaTampung: 25, luasM2: '90.00', kepemilikan: 'M' as const, lisensi: 'L' as const, perangkat: '[Daftar Perangkat PkM 1]', usePenelitian: false, usePkm: true, usePendidikan: false },
];

/**
 * 3.A.2 Penelitian DTPR, Hibah dan Pembiayaan Penelitian — 5 rows across Dosen 1-3, mixed
 * statuses, per the phase file's own seed list. `ketuaIndex`/`anggotaIndexes` are 0-based indexes
 * into `dosenIds`, `mahasiswaCount` takes that many ids off the front of `mahasiswaIds`. `dana`
 * keys are offsets from TS (0/-1/-2); Penelitian 2 leaves TS-2 out on purpose — PRD §8.22's
 * "a blank year prints '—'". `penelitianIds[3]` (Penelitian 4, verified) is the one later linked
 * by both the Publikasi and the HKI below, demonstrating PRD §7.2 rule 4.
 */
const PENELITIAN_SEED = [
  { judul: '[Judul Penelitian 1]', ketuaIndex: 0, anggotaIndexes: [2], mahasiswaCount: 2, jenisHibahLabel: 'Hibah Internal PT', sumberLingkup: 'L' as const, durasiTahun: 2, dana: { '-2': 20_000_000, '-1': 25_000_000, '0': 25_000_000 }, status: 'verified' as const },
  { judul: '[Judul Penelitian 2]', ketuaIndex: 1, anggotaIndexes: [0], mahasiswaCount: 1, jenisHibahLabel: 'Hibah Kemdiktisaintek', sumberLingkup: 'N' as const, durasiTahun: 1, dana: { '-1': 30_000_000, '0': 35_000_000 }, status: 'submitted' as const },
  { judul: '[Judul Penelitian 3]', ketuaIndex: 2, anggotaIndexes: [] as number[], mahasiswaCount: 0, jenisHibahLabel: 'Mandiri', sumberLingkup: 'L' as const, durasiTahun: 1, dana: { '0': 5_000_000 }, status: 'draft' as const },
  { judul: '[Judul Penelitian 4]', ketuaIndex: 0, anggotaIndexes: [1], mahasiswaCount: 3, jenisHibahLabel: 'Hibah Industri/Mitra', sumberLingkup: 'I' as const, durasiTahun: 3, dana: { '-2': 40_000_000, '-1': 45_000_000, '0': 50_000_000 }, status: 'verified' as const },
  { judul: '[Judul Penelitian 5]', ketuaIndex: 1, anggotaIndexes: [] as number[], mahasiswaCount: 0, jenisHibahLabel: 'Hibah Pemerintah Lainnya', sumberLingkup: 'L' as const, durasiTahun: 1, dana: { '-2': 15_000_000 }, status: 'returned' as const },
];

/** 3.A.3 Pengembangan DTPR di Bidang Penelitian — 1 row, verified. */
const PENGEMBANGAN_DTPR_SEED = [{ dosenIndex: 0, jenisLabel: 'Sertifikasi Kompetensi', keterangan: '[Keterangan Pengembangan DTPR 1]' }];

/** 3.C.1 Kerjasama Penelitian — 1 row; Penanggung Jawab is a DTPR, exercising `ownerMode: 'dosen_or_prodi'`. */
const KERJASAMA_SEED = [{ judul: '[Judul Kerjasama Penelitian 1]', penanggungJawabIndex: 1, mitraNama: '[Nama Mitra 1]', sumberLingkup: 'N' as const, durasiTahun: 2, dana: { '-1': 60_000_000, '0': 65_000_000 } }];

/** 3.C.2 Publikasi Penelitian — 2 rows; the second links back to `PENELITIAN_SEED[3]` (Penelitian 4). */
const PUBLIKASI_SEED = [
  { judul: '[Judul Publikasi 1]', dosenIndex: 0, jenis: 'S2' as const, startYearOffset: -1, penelitianIndex: null as number | null, status: 'verified' as const },
  { judul: '[Judul Publikasi 2]', dosenIndex: 1, jenis: 'I' as const, startYearOffset: 0, penelitianIndex: 3, status: 'submitted' as const },
];

/** 3.C.3 Perolehan HKI (Granted) — 1 row, also linked to `PENELITIAN_SEED[3]`. */
const HKI_SEED = [{ judul: '[Judul HKI Penelitian 1]', dosenIndex: 2, jenisLabel: 'Hak Cipta', startYearOffset: -1, penelitianIndex: 3 as number | null }];

/**
 * 4.A.2 PkM — 2 rows (phase 13 — PRD §8.27–§8.31), same shape as `PENELITIAN_SEED` with
 * `kind: 'pkm'`. `pkmIds[0]` (PkM 1, verified) is the one later linked by Diseminasi and HKI PkM
 * below.
 */
const PKM_SEED = [
  { judul: '[Judul PkM 1]', ketuaIndex: 0, anggotaIndexes: [1], mahasiswaCount: 2, jenisHibahLabel: 'Hibah Internal PT', sumberLingkup: 'L' as const, durasiTahun: 1, dana: { '-1': 10_000_000, '0': 12_000_000 }, status: 'verified' as const },
  { judul: '[Judul PkM 2]', ketuaIndex: 1, anggotaIndexes: [] as number[], mahasiswaCount: 0, jenisHibahLabel: 'Mandiri', sumberLingkup: 'L' as const, durasiTahun: 1, dana: { '0': 5_000_000 }, status: 'draft' as const },
];

/** 4.C.1 Kerjasama PkM — 1 row; Penanggung Jawab is a DTPR, same `ownerMode: 'dosen_or_prodi'` exercise as `KERJASAMA_SEED`. */
const KERJASAMA_PKM_SEED = [{ judul: '[Judul Kerjasama PkM 1]', penanggungJawabIndex: 1, mitraNama: '[Nama Mitra 2]', sumberLingkup: 'N' as const, durasiTahun: 1, dana: { '0': 20_000_000 } }];

/** 4.C.2 Diseminasi Hasil PkM — 1 row, linked to `PKM_SEED[0]` (verified); owner mirrors that PkM's Ketua. */
const DISEMINASI_PKM_SEED = [{ pkmIndex: 0 as number, lingkup: 'N' as const, startYearOffset: 0, bentuk: '[Bentuk Diseminasi PkM 1]' }];

/** 4.C.3 Perolehan HKI PkM — 1 row, also linked to `PKM_SEED[0]`. */
const HKI_PKM_SEED = [{ judul: '[Judul HKI PkM 1]', dosenIndex: 0, jenisLabel: 'Hak Cipta', startYearOffset: 0, pkmIndex: 0 as number | null }];

/** 5.1 Sistem Tata Kelola (phase 14 — PRD §8.32) — 2 rows, one verified, one draft. */
const TATA_KELOLA_SEED = [
  { jenisLabel: 'Pendidikan', namaSistem: '[Nama Sistem Informasi 1]', akses: 'internet' as const, unitPengelola: '[Unit Pengelola 1]', status: 'verified' as const },
  { jenisLabel: 'Keuangan', namaSistem: '[Nama Sistem Informasi 2]', akses: 'lokal' as const, unitPengelola: '[Unit Pengelola 2]', status: 'draft' as const },
];

export async function seedDemoData(db: NodePgDatabase): Promise<void> {
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  if (!prodi) throw new Error('seedDemoData: no prodi found; run seedOrganisation first.');
  const prodiId = prodi.id;

  const years = await db.select({ id: academicYearTable.id, startYear: academicYearTable.startYear }).from(academicYearTable);
  const yearByStartYear = new Map(years.map((year) => [year.startYear, year.id]));
  const dtprYearIds = [2023, 2024, 2025].map((startYear) => yearByStartYear.get(startYear)).filter((id): id is string => !!id);

  const jabatanStrukturalOptions = await db.select({ id: refOptionTable.id, label: refOptionTable.label }).from(refOptionTable).where(eq(refOptionTable.type, 'jabatan_struktural'));
  const jabatanStrukturalByLabel = new Map(jabatanStrukturalOptions.map((option) => [option.label, option.id]));
  const jenisMitraOptions = await db.select({ id: refOptionTable.id, label: refOptionTable.label }).from(refOptionTable).where(eq(refOptionTable.type, 'jenis_mitra'));
  const jenisMitraByLabel = new Map(jenisMitraOptions.map((option) => [option.label, option.id]));

  // Dosen + per-year DTPR status (TS-2..TS)
  const dosenIds: string[] = [];
  for (const seed of DOSEN_SEED) {
    const [existing] = await db.select({ id: dosenTable.id }).from(dosenTable).where(and(eq(dosenTable.prodiId, prodiId), eq(dosenTable.nidn, seed.nidn)));
    const dosenId =
      existing?.id ??
      (
        await db
          .insert(dosenTable)
          .values({ prodiId, nidn: seed.nidn, nama: seed.nama, pendidikanTerakhir: seed.pendidikanTerakhir, jabatanFungsional: seed.jabatanFungsional })
          .returning({ id: dosenTable.id })
      )[0]!.id;
    dosenIds.push(dosenId);

    const jabatanStrukturalId = seed.jabatanStrukturalLabel ? jabatanStrukturalByLabel.get(seed.jabatanStrukturalLabel) ?? null : null;
    for (const academicYearId of dtprYearIds) {
      await db
        .insert(dosenYearTable)
        .values({ dosenId, academicYearId, isDtpr: true, jabatanStrukturalId })
        .onConflictDoUpdate({ target: [dosenYearTable.dosenId, dosenYearTable.academicYearId], set: { isDtpr: true, jabatanStrukturalId } });
    }
  }

  // Mahasiswa (20)
  const angkatanYears = [2023, 2024, 2025].map((startYear) => yearByStartYear.get(startYear)!).filter(Boolean);
  for (let index = 1; index <= 20; index += 1) {
    const nim = `231010${String(index).padStart(4, '0')}`;
    const [existing] = await db.select({ id: mahasiswaTable.id }).from(mahasiswaTable).where(and(eq(mahasiswaTable.prodiId, prodiId), eq(mahasiswaTable.nim, nim)));
    if (existing) continue;

    await db.insert(mahasiswaTable).values({
      prodiId,
      nim,
      nama: `[Nama Mahasiswa ${index}]`,
      angkatanYearId: angkatanYears[index % angkatanYears.length]!,
      jalur: index % 10 === 0 ? 'rpl' : 'reguler',
      isAfirmasi: index % 7 === 0,
      isKebutuhanKhusus: index % 11 === 0,
      status: 'aktif',
    });
  }

  // Phase 12's Tridharma Mahasiswa links (3.A.2) need ids, not just NIMs — fetched once, in NIM
  // order, same shape `dosenIds` already collects for Dosen.
  const mahasiswaIds = (await db.select({ id: mahasiswaTable.id }).from(mahasiswaTable).where(eq(mahasiswaTable.prodiId, prodiId)).orderBy(mahasiswaTable.nim)).map((row) => row.id);

  // Mitra (3)
  for (const seed of MITRA_SEED) {
    const [existing] = await db.select({ id: mitraTable.id }).from(mitraTable).where(and(eq(mitraTable.prodiId, prodiId), eq(mitraTable.nama, seed.nama)));
    if (existing) continue;
    await db.insert(mitraTable).values({ prodiId, nama: seed.nama, jenisId: jenisMitraByLabel.get(seed.jenisLabel) ?? null, negara: 'Indonesia' });
  }
  const mitraIdByNama = new Map((await db.select({ id: mitraTable.id, nama: mitraTable.nama }).from(mitraTable).where(eq(mitraTable.prodiId, prodiId))).map((row) => [row.nama, row.id]));

  // Mata Kuliah (8), each with 1-2 pengampu from the seeded Dosen
  const mataKuliahIds: string[] = [];
  for (const [index, seed] of MATA_KULIAH_SEED.entries()) {
    const [existing] = await db.select({ id: mataKuliahTable.id }).from(mataKuliahTable).where(and(eq(mataKuliahTable.prodiId, prodiId), eq(mataKuliahTable.kode, seed.kode)));
    const mataKuliahId =
      existing?.id ??
      (await db.insert(mataKuliahTable).values({ prodiId, kode: seed.kode, nama: seed.nama, sks: seed.sks, semester: seed.semester }).returning({ id: mataKuliahTable.id }))[0]!.id;
    mataKuliahIds.push(mataKuliahId);

    const pengampuIds = [dosenIds[index % dosenIds.length]!, dosenIds[(index + 1) % dosenIds.length]!];
    for (const dosenId of pengampuIds) {
      await db.insert(mkDosenTable).values({ mataKuliahId, dosenId }).onConflictDoNothing({ target: [mkDosenTable.mataKuliahId, mkDosenTable.dosenId] });
    }
  }

  // Profil Lulusan (3)
  const profilLulusanIds: string[] = [];
  for (const [index, seed] of PROFIL_LULUSAN_SEED.entries()) {
    const [existing] = await db.select({ id: profilLulusanTable.id }).from(profilLulusanTable).where(and(eq(profilLulusanTable.prodiId, prodiId), eq(profilLulusanTable.kode, seed.kode)));
    const profilLulusanId = existing?.id ?? (await db.insert(profilLulusanTable).values({ prodiId, kode: seed.kode, deskripsi: seed.deskripsi, sort: index }).returning({ id: profilLulusanTable.id }))[0]!.id;
    profilLulusanIds.push(profilLulusanId);
  }

  // CPL (4) with 2 CPMK each
  const cplCpmkIds: { cplId: string; cpmkIds: string[] }[] = [];
  for (const [index, seed] of CPL_SEED.entries()) {
    const [existing] = await db.select({ id: cplTable.id }).from(cplTable).where(and(eq(cplTable.prodiId, prodiId), eq(cplTable.kode, seed.kode)));
    const cplId = existing?.id ?? (await db.insert(cplTable).values({ prodiId, kode: seed.kode, deskripsi: seed.deskripsi, sort: index }).returning({ id: cplTable.id }))[0]!.id;

    const cpmkIds: string[] = [];
    for (let cpmkIndex = 1; cpmkIndex <= 2; cpmkIndex += 1) {
      const cpmkKode = `CPMK ${cpmkIndex}`;
      const [existingCpmk] = await db.select({ id: cpmkTable.id }).from(cpmkTable).where(and(eq(cpmkTable.cplId, cplId), eq(cpmkTable.kode, cpmkKode)));
      const cpmkId = existingCpmk?.id ?? (await db.insert(cpmkTable).values({ cplId, kode: cpmkKode, deskripsi: `[Deskripsi ${cpmkKode} dari ${seed.kode}]`, sort: cpmkIndex - 1 }).returning({ id: cpmkTable.id }))[0]!.id;
      cpmkIds.push(cpmkId);
    }
    cplCpmkIds.push({ cplId, cpmkIds });
  }

  // Identitas, all three parts at status draft so the demo starts where a prodi would (FR-07).
  // Everything here is skipped when a row already exists: `runSeed` is idempotent and its test
  // asserts row-count stability across two runs.
  const [period] = await db.select({ id: lkpsPeriodTable.id }).from(lkpsPeriodTable).where(eq(lkpsPeriodTable.prodiId, prodiId)).limit(1);
  const peringkatOptions = await db.select({ id: refOptionTable.id, label: refOptionTable.label }).from(refOptionTable).where(eq(refOptionTable.type, 'peringkat_akreditasi'));
  const peringkatId = peringkatOptions.find((option) => option.label === 'Baik Sekali')?.id ?? null;

  if (period) {
    await db
      .insert(identitasPengusulTable)
      .values({
        prodiId,
        periodId: period.id,
        ...IDENTITAS_SEED,
        skPtTanggal: '2015-08-17',
        skPsTanggal: '2016-07-01',
        tahunPertama: 2016,
        peringkatId,
        status: 'draft',
      })
      .onConflictDoNothing();

    // One row flagged "Program studi ini"; `upps_program_period_self_key` allows exactly one per
    // period, so a second seed run must not try to add another.
    const [existingSelf] = await db
      .select({ id: uppsProgramTable.id })
      .from(uppsProgramTable)
      .where(and(eq(uppsProgramTable.periodId, period.id), eq(uppsProgramTable.isSelf, true)));

    if (!existingSelf) {
      await db.insert(uppsProgramTable).values({
        prodiId,
        periodId: period.id,
        jenisProgram: 'Sarjana',
        namaPs: 'Sistem Informasi',
        peringkatId,
        skNomor: '[Nomor SK Akreditasi]',
        skTanggal: '2021-03-15',
        tanggalKadaluarsa: '2026-03-15',
        isSelf: true,
        status: 'draft',
      });
    }

    for (const seed of TIM_PENYUSUN_SEED) {
      const dosenId = dosenIds[seed.dosenIndex];
      if (!dosenId) continue;

      const [existingMember] = await db
        .select({ id: timPenyusunTable.id })
        .from(timPenyusunTable)
        .where(and(eq(timPenyusunTable.periodId, period.id), eq(timPenyusunTable.dosenId, dosenId)));
      if (existingMember) continue;

      const seedDosen = DOSEN_SEED[seed.dosenIndex]!;
      await db.insert(timPenyusunTable).values({
        prodiId,
        periodId: period.id,
        dosenId,
        nama: seedDosen.nama,
        nidn: seedDosen.nidn,
        jabatan: seed.jabatan,
        tanggalPengisian: '2026-01-15',
        status: 'draft',
      });
    }
  }

  // Kriteria 1 (phase 08 — PRD §8.5–§8.10): a handful of rows in mixed statuses, per the phase
  // file's own seed list. `withActor` is not used here — like every other seed row in this file,
  // these are written directly, so the audit trigger records no actor (`v_actor` stays null),
  // same as `identitas`/`upps_program` above.
  if (period) {
    const actors = await db.select({ id: user.id, email: user.email }).from(user).where(inArray(user.email, WORKFLOW_ACTOR_EMAILS));
    const actorIdByEmail = new Map(actors.map((row) => [row.email, row.id]));
    const kaprodiId = actorIdByEmail.get('kaprodi@lkps.local') ?? null;
    const adminProdiId = actorIdByEmail.get('admin.prodi@lkps.local') ?? null;

    // 1.A.1 Pimpinan Unit — 2 rows, both verified (Admin Prodi entered, Kaprodi verified).
    for (const seed of PIMPINAN_UNIT_SEED) {
      const [existing] = await db.select({ id: pimpinanUnitTable.id }).from(pimpinanUnitTable).where(and(eq(pimpinanUnitTable.periodId, period.id), eq(pimpinanUnitTable.unitKerja, seed.unitKerja)));
      if (existing) continue;

      await db.insert(pimpinanUnitTable).values({
        prodiId,
        periodId: period.id,
        ...seed,
        status: 'verified',
        submittedAt: new Date('2026-01-20T09:00:00Z'),
        submittedBy: adminProdiId,
        verifiedAt: new Date('2026-01-22T10:00:00Z'),
        verifiedBy: kaprodiId,
      });
    }

    // 1.A.2 Sumber Dana — 3 rows: 1 verified (ref pick), 1 submitted (ref pick), 1 draft ("Lainnya").
    const sumberDanaOptions = await db.select({ id: refOptionTable.id, label: refOptionTable.label }).from(refOptionTable).where(eq(refOptionTable.type, 'sumber_dana'));
    const sumberDanaByLabel = new Map(sumberDanaOptions.map((option) => [option.label, option.id]));
    const [ts2Id, ts1Id, tsId] = dtprYearIds;

    const [existingYayasan] = await db.select({ id: danaTable.id }).from(danaTable).where(and(eq(danaTable.prodiId, prodiId), eq(danaTable.kind, 'sumber'), eq(danaTable.kategoriId, sumberDanaByLabel.get('Yayasan') ?? '')));
    if (!existingYayasan && sumberDanaByLabel.get('Yayasan')) {
      const [row] = await db
        .insert(danaTable)
        .values({
          prodiId,
          kind: 'sumber',
          kategoriId: sumberDanaByLabel.get('Yayasan'),
          status: 'verified',
          submittedAt: new Date('2026-01-18T09:00:00Z'),
          submittedBy: adminProdiId,
          verifiedAt: new Date('2026-01-21T10:00:00Z'),
          verifiedBy: kaprodiId,
        })
        .returning({ id: danaTable.id });
      if (ts2Id && ts1Id && tsId) {
        await db.insert(danaTahunTable).values([
          { danaId: row!.id, academicYearId: ts2Id, amountRp: 400_000_000 },
          { danaId: row!.id, academicYearId: ts1Id, amountRp: 450_000_000 },
          { danaId: row!.id, academicYearId: tsId, amountRp: 500_000_000 },
        ]);
      }
    }

    const [existingHibah] = await db.select({ id: danaTable.id }).from(danaTable).where(and(eq(danaTable.prodiId, prodiId), eq(danaTable.kind, 'sumber'), eq(danaTable.kategoriId, sumberDanaByLabel.get('Hibah Pemerintah') ?? '')));
    if (!existingHibah && sumberDanaByLabel.get('Hibah Pemerintah')) {
      const [row] = await db
        .insert(danaTable)
        .values({
          prodiId,
          kind: 'sumber',
          kategoriId: sumberDanaByLabel.get('Hibah Pemerintah'),
          status: 'submitted',
          submittedAt: new Date('2026-01-25T09:00:00Z'),
          submittedBy: adminProdiId,
        })
        .returning({ id: danaTable.id });
      if (ts2Id && ts1Id && tsId) {
        await db.insert(danaTahunTable).values([
          { danaId: row!.id, academicYearId: ts2Id, amountRp: 100_000_000 },
          { danaId: row!.id, academicYearId: ts1Id, amountRp: 120_000_000 },
          { danaId: row!.id, academicYearId: tsId, amountRp: 150_000_000 },
        ]);
      }
    }

    const [existingCustomDana] = await db.select({ id: danaTable.id }).from(danaTable).where(and(eq(danaTable.prodiId, prodiId), eq(danaTable.kind, 'sumber'), eq(danaTable.labelCustom, 'Sumbangan Alumni')));
    if (!existingCustomDana) {
      // Draft, and left with no `dana_tahun` rows at all: a draft is not required to have any
      // amounts yet (PRD §8.6's "✓ (0 allowed)" applies only once the entry is submitted).
      await db.insert(danaTable).values({ prodiId, kind: 'sumber', labelCustom: 'Sumbangan Alumni', status: 'draft' });
    }

    // 1.A.3 Penggunaan Dana — 3 rows in mixed statuses (verified, submitted, draft).
    const penggunaanDanaOptions = await db.select({ id: refOptionTable.id, label: refOptionTable.label }).from(refOptionTable).where(eq(refOptionTable.type, 'penggunaan_dana'));
    const penggunaanDanaByLabel = new Map(penggunaanDanaOptions.map((option) => [option.label, option.id]));
    const tsStartYearForKriteria1 = years.find((year) => year.id === tsId)?.startYear;

    for (const seed of PENGGUNAAN_DANA_SEED) {
      const kategoriId = penggunaanDanaByLabel.get(seed.kategoriLabel);
      if (!kategoriId) continue;
      const [existingPenggunaan] = await db
        .select({ id: danaTable.id })
        .from(danaTable)
        .where(and(eq(danaTable.prodiId, prodiId), eq(danaTable.kind, 'penggunaan'), eq(danaTable.kategoriId, kategoriId)));
      if (existingPenggunaan) continue;

      const isDraft = seed.status === 'draft';
      const isVerified = seed.status === 'verified';
      const [row] = await db
        .insert(danaTable)
        .values({
          prodiId,
          kind: 'penggunaan',
          kategoriId,
          status: seed.status,
          submittedAt: isDraft ? null : new Date('2026-01-20T09:00:00Z'),
          submittedBy: isDraft ? null : adminProdiId,
          verifiedAt: isVerified ? new Date('2026-01-22T10:00:00Z') : null,
          verifiedBy: isVerified ? kaprodiId : null,
        })
        .returning({ id: danaTable.id });

      if (seed.amounts && tsStartYearForKriteria1) {
        const danaYearRows = Object.entries(seed.amounts)
          .map(([offset, amountRp]) => ({ academicYearId: yearByStartYear.get(tsStartYearForKriteria1 + Number(offset)), amountRp }))
          .filter((entry): entry is { academicYearId: string; amountRp: number } => !!entry.academicYearId);
        if (danaYearRows.length > 0) {
          await db.insert(danaTahunTable).values(danaYearRows.map((entry) => ({ danaId: row!.id, ...entry })));
        }
      }
    }

    // 1.A.4 EWMP — 3 verified rows and 1 returned (PRD §8.8's seed list), deliberately not on
    // Dosen 2 (`dosenIds[1]`): that is the one Dosen with a real DTPR login (`dtpr1@lkps.local`,
    // per `USER_DOSEN_LINKS`), and `kriteria-1.spec.ts`'s E2E scenario needs that account to start
    // this TS year with no EWMP row at all, so it can exercise an actual create → warning →
    // submit → return → resubmit → verify cycle rather than an edit of an already-verified one.
    // Picked Dosen 1, 3 and 5 for "verified" instead of the phase file's literal "1–3" wording —
    // the specific Dosen numbering is incidental demo flavour, not a product requirement; which
    // three end up verified does not change what PRD §8.8 or FR-08 asks the seed to demonstrate.
    if (tsId) {
      const ewmpSeed = [
        { dosenId: dosenIds[0], submittedBy: adminProdiId, sksManPtSendiri: '4' }, // Dosen 1: no Jabatan Struktural this seed, 0 default — entered manually above it.
        { dosenId: dosenIds[2], submittedBy: adminProdiId, sksManPtSendiri: '0' }, // Dosen 3
        { dosenId: dosenIds[4], submittedBy: adminProdiId, sksManPtSendiri: '0' }, // Dosen 5
      ];

      for (const seed of ewmpSeed) {
        if (!seed.dosenId) continue;
        const [existingEwmp] = await db.select({ id: ewmpTable.id }).from(ewmpTable).where(and(eq(ewmpTable.dosenId, seed.dosenId), eq(ewmpTable.academicYearId, tsId)));
        if (existingEwmp) continue;

        await db.insert(ewmpTable).values({
          prodiId,
          dosenId: seed.dosenId,
          academicYearId: tsId,
          sksPsSendiri: '6',
          sksPsLainPtSendiri: '2',
          sksPtLain: '0',
          sksPenelitian: '2',
          sksPkm: '1',
          sksManPtSendiri: seed.sksManPtSendiri,
          sksManPtLain: '0',
          status: 'verified',
          submittedAt: new Date('2026-02-01T09:00:00Z'),
          submittedBy: seed.submittedBy,
          verifiedAt: new Date('2026-02-03T10:00:00Z'),
          verifiedBy: kaprodiId,
        });
      }

      const dosen4Id = dosenIds[3];
      if (dosen4Id) {
        const [existingEwmp4] = await db.select({ id: ewmpTable.id }).from(ewmpTable).where(and(eq(ewmpTable.dosenId, dosen4Id), eq(ewmpTable.academicYearId, tsId)));
        if (!existingEwmp4) {
          await db.insert(ewmpTable).values({
            prodiId,
            dosenId: dosen4Id,
            academicYearId: tsId,
            sksPsSendiri: '4',
            sksPsLainPtSendiri: '0',
            sksPtLain: '0',
            sksPenelitian: '1',
            sksPkm: '0',
            sksManPtSendiri: '0',
            sksManPtLain: '0',
            status: 'returned',
            submittedAt: new Date('2026-02-05T09:00:00Z'),
            submittedBy: adminProdiId,
            returnNote: 'Total SKS terlalu rendah untuk beban DTPR; mohon dilengkapi dan diajukan kembali.',
          });
        }
      }
    }

    // 1.A.5 Kualifikasi Tenaga Kependidikan (TS) — 3 rows in mixed statuses.
    if (tsId) {
      const jenisTendikOptions = await db.select({ id: refOptionTable.id, label: refOptionTable.label }).from(refOptionTable).where(eq(refOptionTable.type, 'jenis_tendik'));
      const jenisTendikByLabel = new Map(jenisTendikOptions.map((option) => [option.label, option.id]));

      for (const seed of TENDIK_SEED) {
        const jenisId = jenisTendikByLabel.get(seed.jenisLabel);
        if (!jenisId) continue;
        const [existingTendik] = await db
          .select({ id: tendikKualifikasiTable.id })
          .from(tendikKualifikasiTable)
          .where(and(eq(tendikKualifikasiTable.prodiId, prodiId), eq(tendikKualifikasiTable.academicYearId, tsId), eq(tendikKualifikasiTable.jenisId, jenisId)));
        if (existingTendik) continue;

        const isDraft = seed.status === 'draft';
        const isVerified = seed.status === 'verified';
        await db.insert(tendikKualifikasiTable).values({
          prodiId,
          academicYearId: tsId,
          jenisId,
          nS3: seed.nS3,
          nS2: seed.nS2,
          nS1: seed.nS1,
          nD4: seed.nD4,
          nD3: seed.nD3,
          nD2: seed.nD2,
          nD1: seed.nD1,
          nSma: seed.nSma,
          unitKerja: seed.unitKerja,
          status: seed.status,
          submittedAt: isDraft ? null : new Date('2026-02-02T09:00:00Z'),
          submittedBy: isDraft ? null : adminProdiId,
          verifiedAt: isVerified ? new Date('2026-02-04T10:00:00Z') : null,
          verifiedBy: isVerified ? kaprodiId : null,
        });
      }
    }

    // 1.B Unit SPMI — 1 verified row (UPPS, with all 3 evidence slots linked below) and 1 draft row (PS).
    const [existingSpmiUpps] = await db.select({ id: spmiUnitTable.id }).from(spmiUnitTable).where(and(eq(spmiUnitTable.periodId, period.id), eq(spmiUnitTable.level, 'UPPS')));
    if (!existingSpmiUpps) {
      await db.insert(spmiUnitTable).values({
        prodiId,
        periodId: period.id,
        level: 'UPPS',
        nama: 'Unit Penjaminan Mutu Fakultas',
        jumlahAuditor: 4,
        certified: 3,
        nonCertified: 1,
        frekuensiPerTahun: 2,
        status: 'verified',
        submittedAt: new Date('2026-02-02T09:00:00Z'),
        submittedBy: adminProdiId,
        verifiedAt: new Date('2026-02-04T10:00:00Z'),
        verifiedBy: kaprodiId,
      });
    }

    const [existingSpmi] = await db.select({ id: spmiUnitTable.id }).from(spmiUnitTable).where(and(eq(spmiUnitTable.periodId, period.id), eq(spmiUnitTable.level, 'PS')));
    if (!existingSpmi) {
      await db.insert(spmiUnitTable).values({
        prodiId,
        periodId: period.id,
        level: 'PS',
        nama: 'Gugus Kendali Mutu Program Studi',
        jumlahAuditor: 2,
        certified: 1,
        nonCertified: 1,
        frekuensiPerTahun: 2,
        status: 'draft',
      });
    }

    // 2.A.1 Data Mahasiswa — TS-2, TS-1, TS, all verified; TS-3 deliberately left with no row.
    if (tsId) {
      const tsStartYear = years.find((year) => year.id === tsId)?.startYear;
      if (tsStartYear) {
        for (const seed of MHS_DATA_SEED) {
          const { startYearOffset, ...fields } = seed;
          const academicYearId = yearByStartYear.get(tsStartYear + startYearOffset);
          if (!academicYearId) continue;

          const [existingMhsData] = await db.select({ id: mhsDataTable.id }).from(mhsDataTable).where(and(eq(mhsDataTable.prodiId, prodiId), eq(mhsDataTable.academicYearId, academicYearId)));
          if (existingMhsData) continue;

          await db.insert(mhsDataTable).values({
            prodiId,
            academicYearId,
            ...fields,
            status: 'verified',
            submittedAt: new Date('2026-02-10T09:00:00Z'),
            submittedBy: adminProdiId,
            verifiedAt: new Date('2026-02-12T10:00:00Z'),
            verifiedBy: kaprodiId,
          });
        }

        // 2.A.2 Keragaman Asal Mahasiswa — 2 rows, both verified.
        for (const seed of MHS_ASAL_SEED) {
          const [existingMhsAsal] = await db.select({ id: mhsAsalTable.id }).from(mhsAsalTable).where(and(eq(mhsAsalTable.prodiId, prodiId), eq(mhsAsalTable.kategori, seed.kategori)));
          if (existingMhsAsal) continue;

          const [row] = await db
            .insert(mhsAsalTable)
            .values({
              prodiId,
              kategori: seed.kategori,
              rincian: seed.rincian,
              status: 'verified',
              submittedAt: new Date('2026-02-10T09:00:00Z'),
              submittedBy: adminProdiId,
              verifiedAt: new Date('2026-02-12T10:00:00Z'),
              verifiedBy: kaprodiId,
            })
            .returning({ id: mhsAsalTable.id });

          const yearRows = Object.entries(seed.jumlah)
            .map(([offset, jumlah]) => ({ academicYearId: yearByStartYear.get(tsStartYear + Number(offset)), jumlah }))
            .filter((entry): entry is { academicYearId: string; jumlah: number } => !!entry.academicYearId);
          if (yearRows.length > 0) {
            await db.insert(mhsAsalTahunTable).values(yearRows.map((entry) => ({ mhsAsalId: row!.id, ...entry })));
          }
        }

        // 2.A.3 Kondisi Jumlah Mahasiswa — cohorts TS-2..TS in mixed statuses (verified, submitted, draft).
        for (const seed of MHS_KONDISI_SEED) {
          const cohortYearId = yearByStartYear.get(tsStartYear + seed.startYearOffset);
          if (!cohortYearId) continue;

          const [existingMhsKondisi] = await db
            .select({ id: mhsKondisiTable.id })
            .from(mhsKondisiTable)
            .where(and(eq(mhsKondisiTable.periodId, period.id), eq(mhsKondisiTable.cohortYearId, cohortYearId)));
          if (existingMhsKondisi) continue;

          const isDraft = seed.status === 'draft';
          const isVerified = seed.status === 'verified';
          await db.insert(mhsKondisiTable).values({
            prodiId,
            periodId: period.id,
            cohortYearId,
            aktifTs: seed.aktifTs,
            lulusTs: seed.lulusTs,
            doTs: seed.doTs,
            status: seed.status,
            submittedAt: isDraft ? null : new Date('2026-02-10T09:00:00Z'),
            submittedBy: isDraft ? null : adminProdiId,
            verifiedAt: isVerified ? new Date('2026-02-12T10:00:00Z') : null,
            verifiedBy: isVerified ? kaprodiId : null,
          });
        }

        // Data Lulusan (2.B.4/2.B.5) — TS-2 and TS-1 verified, TS left with no row.
        for (const seed of LULUSAN_SEED) {
          const { startYearOffset, ...fields } = seed;
          const academicYearId = yearByStartYear.get(tsStartYear + startYearOffset);
          if (!academicYearId) continue;

          const [existingLulusan] = await db.select({ id: lulusanTable.id }).from(lulusanTable).where(and(eq(lulusanTable.prodiId, prodiId), eq(lulusanTable.academicYearId, academicYearId)));
          if (existingLulusan) continue;

          await db.insert(lulusanTable).values({
            prodiId,
            academicYearId,
            ...fields,
            status: 'verified',
            submittedAt: new Date('2026-02-10T09:00:00Z'),
            submittedBy: adminProdiId,
            verifiedAt: new Date('2026-02-12T10:00:00Z'),
            verifiedBy: kaprodiId,
          });
        }

        // 2.B.6 Kepuasan Pengguna Lulusan (TS) — verified singleton with all 7 fixed rows summing to 100%.
        const [existingKepuasan] = await db
          .select({ id: kepuasanSurveyTable.id })
          .from(kepuasanSurveyTable)
          .where(and(eq(kepuasanSurveyTable.prodiId, prodiId), eq(kepuasanSurveyTable.academicYearId, tsId)));
        if (!existingKepuasan) {
          const [survey] = await db
            .insert(kepuasanSurveyTable)
            .values({
              prodiId,
              academicYearId: tsId,
              jumlahResponden: 30,
              status: 'verified',
              submittedAt: new Date('2026-02-10T09:00:00Z'),
              submittedBy: adminProdiId,
              verifiedAt: new Date('2026-02-12T10:00:00Z'),
              verifiedBy: kaprodiId,
            })
            .returning({ id: kepuasanSurveyTable.id });

          await db.insert(kepuasanItemTable).values(
            KEPUASAN_ITEMS_SEED.map((item) => ({
              surveyId: survey!.id,
              kemampuan: item.kemampuan,
              pctSangatBaik: item.pctSangatBaik,
              pctBaik: item.pctBaik,
              pctCukup: item.pctCukup,
              pctKurang: item.pctKurang,
              rencanaTindakLanjut: item.rencanaTindakLanjut,
            })),
          );
        }

        // 2.C Fleksibilitas Dalam Proses Pembelajaran — 2 entries, both verified.
        const bentukPembelajaranOptions = await db.select({ id: refOptionTable.id, label: refOptionTable.label }).from(refOptionTable).where(eq(refOptionTable.type, 'bentuk_pembelajaran'));
        const bentukByLabel = new Map(bentukPembelajaranOptions.map((option) => [option.label, option.id]));

        for (const seed of FLEKSIBILITAS_SEED) {
          const bentukId = seed.bentukLabel ? bentukByLabel.get(seed.bentukLabel) : undefined;
          const [existingFleksibilitas] = seed.labelCustom
            ? await db.select({ id: fleksibilitasTable.id }).from(fleksibilitasTable).where(and(eq(fleksibilitasTable.prodiId, prodiId), eq(fleksibilitasTable.labelCustom, seed.labelCustom)))
            : await db.select({ id: fleksibilitasTable.id }).from(fleksibilitasTable).where(and(eq(fleksibilitasTable.prodiId, prodiId), eq(fleksibilitasTable.bentukId, bentukId ?? '')));
          if (existingFleksibilitas || (seed.bentukLabel && !bentukId)) continue;

          const [row] = await db
            .insert(fleksibilitasTable)
            .values({
              prodiId,
              bentukId,
              labelCustom: seed.labelCustom,
              status: 'verified',
              submittedAt: new Date('2026-02-10T09:00:00Z'),
              submittedBy: adminProdiId,
              verifiedAt: new Date('2026-02-12T10:00:00Z'),
              verifiedBy: kaprodiId,
            })
            .returning({ id: fleksibilitasTable.id });

          const yearRows = Object.entries(seed.jumlah)
            .map(([offset, jumlah]) => ({ academicYearId: yearByStartYear.get(tsStartYear + Number(offset)), jumlah }))
            .filter((entry): entry is { academicYearId: string; jumlah: number } => !!entry.academicYearId);
          if (yearRows.length > 0) {
            await db.insert(fleksibilitasTahunTable).values(yearRows.map((entry) => ({ fleksibilitasId: row!.id, ...entry })));
          }
        }

        // 2.D Rekognisi dan Apresiasi Kompetensi Lulusan — 1 entry, verified.
        const sumberRekognisiOptions = await db.select({ id: refOptionTable.id, label: refOptionTable.label }).from(refOptionTable).where(eq(refOptionTable.type, 'sumber_rekognisi'));
        const sumberByLabel = new Map(sumberRekognisiOptions.map((option) => [option.label, option.id]));

        for (const seed of REKOGNISI_SEED) {
          const sumberId = sumberByLabel.get(seed.sumberLabel);
          if (!sumberId) continue;

          const [existingRekognisi] = await db
            .select({ id: rekognisiTable.id })
            .from(rekognisiTable)
            .where(and(eq(rekognisiTable.prodiId, prodiId), eq(rekognisiTable.sumberId, sumberId), eq(rekognisiTable.jenisPengakuan, seed.jenisPengakuan)));
          if (existingRekognisi) continue;

          const [row] = await db
            .insert(rekognisiTable)
            .values({
              prodiId,
              sumberId,
              jenisPengakuan: seed.jenisPengakuan,
              status: 'verified',
              submittedAt: new Date('2026-02-10T09:00:00Z'),
              submittedBy: adminProdiId,
              verifiedAt: new Date('2026-02-12T10:00:00Z'),
              verifiedBy: kaprodiId,
            })
            .returning({ id: rekognisiTable.id });

          const yearRows = Object.entries(seed.jumlah)
            .map(([offset, jumlah]) => ({ academicYearId: yearByStartYear.get(tsStartYear + Number(offset)), jumlah }))
            .filter((entry): entry is { academicYearId: string; jumlah: number } => !!entry.academicYearId);
          if (yearRows.length > 0) {
            await db.insert(rekognisiTahunTable).values(yearRows.map((entry) => ({ rekognisiId: row!.id, ...entry })));
          }
        }
      }
    }

    // 2.B.1–2.B.3 Pemetaan Kurikulum (phase 10, PRD §8.14–§8.16): mappings seeded, the shared
    // record left in `draft` (the table's own default) — like 2.A.1's TS-3, a genuine gap so
    // `kriteria-2-kurikulum.spec.ts` can exercise a real map → submit → verify cycle rather than
    // editing an already-submitted one. MK008 (`mataKuliahIds[7]`) is deliberately excluded from
    // both `mk_pl` and `cpmk_mk` — the one Mata Kuliah the phase file asks to leave wholly
    // unmapped, so V-23 warns on it.
    for (const [mkIndex, plIndexes] of Object.entries(MK_PL_SEED)) {
      const mataKuliahId = mataKuliahIds[Number(mkIndex)];
      if (!mataKuliahId) continue;
      for (const plIndex of plIndexes) {
        const profilLulusanId = profilLulusanIds[plIndex];
        if (!profilLulusanId) continue;
        await db.insert(mkPlTable).values({ mataKuliahId, profilLulusanId }).onConflictDoNothing({ target: [mkPlTable.mataKuliahId, mkPlTable.profilLulusanId] });
      }
    }

    for (const [cplIndex, plIndexes] of Object.entries(CPL_PL_SEED)) {
      const cplId = cplCpmkIds[Number(cplIndex)]?.cplId;
      if (!cplId) continue;
      for (const plIndex of plIndexes) {
        const profilLulusanId = profilLulusanIds[plIndex];
        if (!profilLulusanId) continue;
        await db.insert(cplPlTable).values({ cplId, profilLulusanId }).onConflictDoNothing({ target: [cplPlTable.cplId, cplPlTable.profilLulusanId] });
      }
    }

    for (const [cplIndex, perCpmkMkIndexes] of Object.entries(CPMK_MK_SEED)) {
      const cpmkIds = cplCpmkIds[Number(cplIndex)]?.cpmkIds ?? [];
      for (const [cpmkIndex, mkIndexes] of perCpmkMkIndexes.entries()) {
        const cpmkId = cpmkIds[cpmkIndex];
        if (!cpmkId) continue;
        for (const mkIndex of mkIndexes) {
          const mataKuliahId = mataKuliahIds[mkIndex];
          if (!mataKuliahId) continue;
          await db.insert(cpmkMkTable).values({ cpmkId, mataKuliahId }).onConflictDoNothing({ target: [cpmkMkTable.cpmkId, cpmkMkTable.mataKuliahId] });
        }
      }
    }

    const [existingKurikulumPemetaan] = await db.select({ id: kurikulumPemetaanTable.id }).from(kurikulumPemetaanTable).where(eq(kurikulumPemetaanTable.periodId, period.id));
    if (!existingKurikulumPemetaan) {
      await db.insert(kurikulumPemetaanTable).values({ prodiId, periodId: period.id });
    }

    // Kriteria 3 (phase 12 — PRD §8.21–§8.26): Prasarana, Penelitian, Pengembangan DTPR,
    // Kerjasama Penelitian, Publikasi and HKI, per the phase file's own seed list. Written
    // directly like every other row in this file — no `saveEntry`, no actor on the audit trigger
    // — so `ownerDosenId` is set by hand on every `dosen`/`dosen_or_prodi` row, since that column
    // is normally written by `saveEntry`, not by a bare INSERT. `dosenIds[1]` is `dtpr1@lkps.local`
    // (`USER_DOSEN_LINKS`), so its rows record that DTPR's own user id as `submittedBy` rather
    // than Admin Prodi's — FR-09 AC6's "owner stays the DTPR, actor is whoever really submitted".
    const [dtpr1Actor] = await db.select({ id: user.id }).from(user).where(eq(user.email, 'dtpr1@lkps.local'));
    const dtpr1UserId = dtpr1Actor?.id ?? null;
    const tsStartYearForKriteria3 = years.find((year) => year.id === tsId)?.startYear;

    if (tsStartYearForKriteria3) {
      const yearIdForOffset = (offset: number) => yearByStartYear.get(tsStartYearForKriteria3 + offset);

      // 3.A.1 / 4.A.1 / 5.2 Sarana dan Prasarana — covers Penelitian, PkM, and Pendidikan views.
      for (const seed of PRASARANA_SEED) {
        const [existing] = await db.select({ id: prasaranaTable.id }).from(prasaranaTable).where(and(eq(prasaranaTable.prodiId, prodiId), eq(prasaranaTable.nama, seed.nama)));
        if (existing) continue;

        await db.insert(prasaranaTable).values({
          prodiId,
          nama: seed.nama,
          dayaTampung: seed.dayaTampung,
          luasM2: seed.luasM2,
          kepemilikan: seed.kepemilikan,
          lisensi: seed.lisensi,
          perangkat: seed.perangkat,
          usePenelitian: seed.usePenelitian,
          usePkm: seed.usePkm,
          usePendidikan: seed.usePendidikan,
          status: 'verified',
          submittedAt: new Date('2026-02-15T09:00:00Z'),
          submittedBy: adminProdiId,
          verifiedAt: new Date('2026-02-17T10:00:00Z'),
          verifiedBy: kaprodiId,
        });
      }

      // 3.A.2 Penelitian DTPR, Hibah dan Pembiayaan Penelitian — 5 rows, mixed statuses.
      // `penelitianIds` is collected so 3.C.2/3.C.3 below can link back into it (Penelitian 4).
      const jenisHibahOptions = await db.select({ id: refOptionTable.id, label: refOptionTable.label }).from(refOptionTable).where(eq(refOptionTable.type, 'jenis_hibah'));
      const jenisHibahByLabel = new Map(jenisHibahOptions.map((option) => [option.label, option.id]));
      const penelitianIds: (string | null)[] = [];

      for (const seed of PENELITIAN_SEED) {
        const [existingPenelitian] = await db.select({ id: tridharmaTable.id }).from(tridharmaTable).where(and(eq(tridharmaTable.kind, 'penelitian'), eq(tridharmaTable.judul, seed.judul)));
        if (existingPenelitian) {
          penelitianIds.push(existingPenelitian.id);
          continue;
        }

        const ketuaDosenId = dosenIds[seed.ketuaIndex];
        if (!ketuaDosenId) {
          penelitianIds.push(null);
          continue;
        }

        const isDraft = seed.status === 'draft';
        const isVerified = seed.status === 'verified';
        const submittedBy = ketuaDosenId === dosenIds[1] ? dtpr1UserId : adminProdiId;

        const [penelitianRow] = await db
          .insert(tridharmaTable)
          .values({
            prodiId,
            ownerDosenId: ketuaDosenId,
            kind: 'penelitian',
            judul: seed.judul,
            jenisHibahId: jenisHibahByLabel.get(seed.jenisHibahLabel) ?? null,
            sumberLingkup: seed.sumberLingkup,
            durasiTahun: seed.durasiTahun,
            status: seed.status,
            submittedAt: isDraft ? null : new Date('2026-02-18T09:00:00Z'),
            submittedBy: isDraft ? null : submittedBy,
            verifiedAt: isVerified ? new Date('2026-02-20T10:00:00Z') : null,
            verifiedBy: isVerified ? kaprodiId : null,
            returnNote: seed.status === 'returned' ? 'Rincian pembiayaan belum lengkap untuk semua tahun; mohon dilengkapi dan diajukan kembali.' : null,
          })
          .returning({ id: tridharmaTable.id });
        const tridharmaId = penelitianRow!.id;
        penelitianIds.push(tridharmaId);

        await db.insert(tridharmaDosenTable).values({ tridharmaId, dosenId: ketuaDosenId, peran: 'ketua' });
        for (const anggotaIndex of seed.anggotaIndexes) {
          const anggotaDosenId = dosenIds[anggotaIndex];
          if (!anggotaDosenId) continue;
          await db
            .insert(tridharmaDosenTable)
            .values({ tridharmaId, dosenId: anggotaDosenId, peran: 'anggota' })
            .onConflictDoNothing({ target: [tridharmaDosenTable.tridharmaId, tridharmaDosenTable.dosenId] });
        }
        for (let studentOffset = 0; studentOffset < seed.mahasiswaCount; studentOffset += 1) {
          const studentId = mahasiswaIds[studentOffset];
          if (!studentId) continue;
          await db
            .insert(tridharmaMahasiswaTable)
            .values({ tridharmaId, mahasiswaId: studentId })
            .onConflictDoNothing({ target: [tridharmaMahasiswaTable.tridharmaId, tridharmaMahasiswaTable.mahasiswaId] });
        }

        const danaRows = Object.entries(seed.dana)
          .map(([offset, amountRp]) => ({ academicYearId: yearIdForOffset(Number(offset)), amountRp }))
          .filter((entry): entry is { academicYearId: string; amountRp: number } => !!entry.academicYearId);
        if (danaRows.length > 0) {
          await db.insert(tridharmaDanaTable).values(danaRows.map((entry) => ({ tridharmaId, ...entry })));
        }
      }

      // 3.A.3 Pengembangan DTPR di Bidang Penelitian — 1 row, verified.
      const jenisPengembanganOptions = await db.select({ id: refOptionTable.id, label: refOptionTable.label }).from(refOptionTable).where(eq(refOptionTable.type, 'jenis_pengembangan_dtpr'));
      const jenisPengembanganByLabel = new Map(jenisPengembanganOptions.map((option) => [option.label, option.id]));

      for (const seed of PENGEMBANGAN_DTPR_SEED) {
        const dosenId = dosenIds[seed.dosenIndex];
        if (!dosenId) continue;
        const [existingPengembangan] = await db
          .select({ id: pengembanganDtprTable.id })
          .from(pengembanganDtprTable)
          .where(and(eq(pengembanganDtprTable.dosenId, dosenId), eq(pengembanganDtprTable.academicYearId, tsId!)));
        if (existingPengembangan) continue;

        await db.insert(pengembanganDtprTable).values({
          prodiId,
          ownerDosenId: dosenId,
          dosenId,
          jenisId: jenisPengembanganByLabel.get(seed.jenisLabel) ?? null,
          academicYearId: tsId!,
          keterangan: seed.keterangan,
          status: 'verified',
          submittedAt: new Date('2026-02-18T09:00:00Z'),
          submittedBy: adminProdiId,
          verifiedAt: new Date('2026-02-20T10:00:00Z'),
          verifiedBy: kaprodiId,
        });
      }

      // 3.C.1 Kerjasama Penelitian — 1 row; Penanggung Jawab is `dtpr1`, exercising `ownerMode: 'dosen_or_prodi'`.
      for (const seed of KERJASAMA_SEED) {
        const [existingKerjasama] = await db.select({ id: kerjasamaTable.id }).from(kerjasamaTable).where(and(eq(kerjasamaTable.kind, 'penelitian'), eq(kerjasamaTable.judul, seed.judul)));
        if (existingKerjasama) continue;

        const penanggungJawabDosenId = dosenIds[seed.penanggungJawabIndex] ?? null;
        const [kerjasamaRow] = await db
          .insert(kerjasamaTable)
          .values({
            prodiId,
            ownerDosenId: penanggungJawabDosenId,
            kind: 'penelitian',
            judul: seed.judul,
            mitraId: mitraIdByNama.get(seed.mitraNama) ?? null,
            sumberLingkup: seed.sumberLingkup,
            durasiTahun: seed.durasiTahun,
            status: 'verified',
            submittedAt: new Date('2026-02-18T09:00:00Z'),
            submittedBy: penanggungJawabDosenId ? dtpr1UserId : adminProdiId,
            verifiedAt: new Date('2026-02-20T10:00:00Z'),
            verifiedBy: kaprodiId,
          })
          .returning({ id: kerjasamaTable.id });

        const danaRows = Object.entries(seed.dana)
          .map(([offset, amountRp]) => ({ academicYearId: yearIdForOffset(Number(offset)), amountRp }))
          .filter((entry): entry is { academicYearId: string; amountRp: number } => !!entry.academicYearId);
        if (danaRows.length > 0) {
          await db.insert(kerjasamaDanaTable).values(danaRows.map((entry) => ({ kerjasamaId: kerjasamaRow!.id, ...entry })));
        }
      }

      // 3.C.2 Publikasi Penelitian — 2 rows; the second links back to Penelitian 4.
      for (const seed of PUBLIKASI_SEED) {
        const dosenId = dosenIds[seed.dosenIndex];
        const academicYearId = yearIdForOffset(seed.startYearOffset);
        if (!dosenId || !academicYearId) continue;

        const [existingPublikasi] = await db.select({ id: publikasiTable.id }).from(publikasiTable).where(and(eq(publikasiTable.dosenId, dosenId), eq(publikasiTable.judul, seed.judul)));
        if (existingPublikasi) continue;

        const tridharmaId = seed.penelitianIndex !== null ? penelitianIds[seed.penelitianIndex] ?? null : null;
        const isVerified = seed.status === 'verified';
        await db.insert(publikasiTable).values({
          prodiId,
          ownerDosenId: dosenId,
          dosenId,
          judul: seed.judul,
          jenis: seed.jenis,
          academicYearId,
          tridharmaId,
          status: seed.status,
          submittedAt: new Date('2026-02-18T09:00:00Z'),
          submittedBy: dosenId === dosenIds[1] ? dtpr1UserId : adminProdiId,
          verifiedAt: isVerified ? new Date('2026-02-20T10:00:00Z') : null,
          verifiedBy: isVerified ? kaprodiId : null,
        });
      }

      // 3.C.3 Perolehan HKI (Granted) — 1 row, also linked to Penelitian 4.
      const jenisHkiOptions = await db.select({ id: refOptionTable.id, label: refOptionTable.label }).from(refOptionTable).where(eq(refOptionTable.type, 'jenis_hki'));
      const jenisHkiByLabel = new Map(jenisHkiOptions.map((option) => [option.label, option.id]));

      for (const seed of HKI_SEED) {
        const dosenId = dosenIds[seed.dosenIndex];
        const academicYearId = yearIdForOffset(seed.startYearOffset);
        if (!dosenId || !academicYearId) continue;

        const [existingHki] = await db.select({ id: hkiTable.id }).from(hkiTable).where(and(eq(hkiTable.kind, 'penelitian'), eq(hkiTable.judul, seed.judul)));
        if (existingHki) continue;

        const tridharmaId = seed.penelitianIndex !== null ? penelitianIds[seed.penelitianIndex] ?? null : null;
        await db.insert(hkiTable).values({
          prodiId,
          ownerDosenId: dosenId,
          kind: 'penelitian',
          judul: seed.judul,
          jenisId: jenisHkiByLabel.get(seed.jenisLabel) ?? null,
          dosenId,
          academicYearId,
          tridharmaId,
          status: 'verified',
          submittedAt: new Date('2026-02-18T09:00:00Z'),
          submittedBy: adminProdiId,
          verifiedAt: new Date('2026-02-20T10:00:00Z'),
          verifiedBy: kaprodiId,
        });
      }

      // Kriteria 4 (phase 13 — PRD §8.27–§8.31): PkM, Kerjasama PkM, Diseminasi Hasil PkM and
      // HKI PkM. 4.A.1 Sarana PkM is seeded via `PRASARANA_SEED` (`usePkm: true`), and the
      // remaining tables reuse `tridharma`/`kerjasama`/`hki` with `kind: 'pkm'`.
      const pkmIds: (string | null)[] = [];

      for (const seed of PKM_SEED) {
        const [existingPkm] = await db.select({ id: tridharmaTable.id }).from(tridharmaTable).where(and(eq(tridharmaTable.kind, 'pkm'), eq(tridharmaTable.judul, seed.judul)));
        if (existingPkm) {
          pkmIds.push(existingPkm.id);
          continue;
        }

        const ketuaDosenId = dosenIds[seed.ketuaIndex];
        if (!ketuaDosenId) {
          pkmIds.push(null);
          continue;
        }

        const isDraft = seed.status === 'draft';
        const isVerified = seed.status === 'verified';
        const submittedBy = ketuaDosenId === dosenIds[1] ? dtpr1UserId : adminProdiId;

        const [pkmRow] = await db
          .insert(tridharmaTable)
          .values({
            prodiId,
            ownerDosenId: ketuaDosenId,
            kind: 'pkm',
            judul: seed.judul,
            jenisHibahId: jenisHibahByLabel.get(seed.jenisHibahLabel) ?? null,
            sumberLingkup: seed.sumberLingkup,
            durasiTahun: seed.durasiTahun,
            status: seed.status,
            submittedAt: isDraft ? null : new Date('2026-02-18T09:00:00Z'),
            submittedBy: isDraft ? null : submittedBy,
            verifiedAt: isVerified ? new Date('2026-02-20T10:00:00Z') : null,
            verifiedBy: isVerified ? kaprodiId : null,
          })
          .returning({ id: tridharmaTable.id });
        const tridharmaId = pkmRow!.id;
        pkmIds.push(tridharmaId);

        await db.insert(tridharmaDosenTable).values({ tridharmaId, dosenId: ketuaDosenId, peran: 'ketua' });
        for (const anggotaIndex of seed.anggotaIndexes) {
          const anggotaDosenId = dosenIds[anggotaIndex];
          if (!anggotaDosenId) continue;
          await db
            .insert(tridharmaDosenTable)
            .values({ tridharmaId, dosenId: anggotaDosenId, peran: 'anggota' })
            .onConflictDoNothing({ target: [tridharmaDosenTable.tridharmaId, tridharmaDosenTable.dosenId] });
        }
        for (let studentOffset = 0; studentOffset < seed.mahasiswaCount; studentOffset += 1) {
          const studentId = mahasiswaIds[studentOffset];
          if (!studentId) continue;
          await db
            .insert(tridharmaMahasiswaTable)
            .values({ tridharmaId, mahasiswaId: studentId })
            .onConflictDoNothing({ target: [tridharmaMahasiswaTable.tridharmaId, tridharmaMahasiswaTable.mahasiswaId] });
        }

        const pkmDanaRows = Object.entries(seed.dana)
          .map(([offset, amountRp]) => ({ academicYearId: yearIdForOffset(Number(offset)), amountRp }))
          .filter((entry): entry is { academicYearId: string; amountRp: number } => !!entry.academicYearId);
        if (pkmDanaRows.length > 0) {
          await db.insert(tridharmaDanaTable).values(pkmDanaRows.map((entry) => ({ tridharmaId, ...entry })));
        }
      }

      // 4.C.1 Kerjasama PkM — 1 row; Penanggung Jawab is `dtpr1`, exercising `ownerMode: 'dosen_or_prodi'`.
      for (const seed of KERJASAMA_PKM_SEED) {
        const [existingKerjasamaPkm] = await db.select({ id: kerjasamaTable.id }).from(kerjasamaTable).where(and(eq(kerjasamaTable.kind, 'pkm'), eq(kerjasamaTable.judul, seed.judul)));
        if (existingKerjasamaPkm) continue;

        const penanggungJawabDosenId = dosenIds[seed.penanggungJawabIndex] ?? null;
        const [kerjasamaPkmRow] = await db
          .insert(kerjasamaTable)
          .values({
            prodiId,
            ownerDosenId: penanggungJawabDosenId,
            kind: 'pkm',
            judul: seed.judul,
            mitraId: mitraIdByNama.get(seed.mitraNama) ?? null,
            sumberLingkup: seed.sumberLingkup,
            durasiTahun: seed.durasiTahun,
            status: 'verified',
            submittedAt: new Date('2026-02-18T09:00:00Z'),
            submittedBy: penanggungJawabDosenId ? dtpr1UserId : adminProdiId,
            verifiedAt: new Date('2026-02-20T10:00:00Z'),
            verifiedBy: kaprodiId,
          })
          .returning({ id: kerjasamaTable.id });

        const kerjasamaPkmDanaRows = Object.entries(seed.dana)
          .map(([offset, amountRp]) => ({ academicYearId: yearIdForOffset(Number(offset)), amountRp }))
          .filter((entry): entry is { academicYearId: string; amountRp: number } => !!entry.academicYearId);
        if (kerjasamaPkmDanaRows.length > 0) {
          await db.insert(kerjasamaDanaTable).values(kerjasamaPkmDanaRows.map((entry) => ({ kerjasamaId: kerjasamaPkmRow!.id, ...entry })));
        }
      }

      // 4.C.2 Diseminasi Hasil PkM — 1 row, linked to `PKM_SEED[0]` (verified). Owner is that
      // PkM's current Ketua, read rather than re-picked — the same server-resolved-owner rule
      // `createDiseminasiPkmAction` enforces, exercised directly here since this script writes
      // tables, not through actions.
      for (const seed of DISEMINASI_PKM_SEED) {
        const tridharmaId = pkmIds[seed.pkmIndex];
        const academicYearId = yearIdForOffset(seed.startYearOffset);
        if (!tridharmaId || !academicYearId) continue;

        const [existingDiseminasi] = await db.select({ id: diseminasiTable.id }).from(diseminasiTable).where(and(eq(diseminasiTable.tridharmaId, tridharmaId), eq(diseminasiTable.bentuk, seed.bentuk)));
        if (existingDiseminasi) continue;

        const [ketuaRow] = await db.select({ dosenId: tridharmaDosenTable.dosenId }).from(tridharmaDosenTable).where(and(eq(tridharmaDosenTable.tridharmaId, tridharmaId), eq(tridharmaDosenTable.peran, 'ketua')));
        const ownerDosenId = ketuaRow?.dosenId ?? null;
        if (!ownerDosenId) continue;

        await db.insert(diseminasiTable).values({
          prodiId,
          ownerDosenId,
          tridharmaId,
          lingkup: seed.lingkup,
          academicYearId,
          bentuk: seed.bentuk,
          status: 'verified',
          submittedAt: new Date('2026-02-18T09:00:00Z'),
          submittedBy: ownerDosenId === dosenIds[1] ? dtpr1UserId : adminProdiId,
          verifiedAt: new Date('2026-02-20T10:00:00Z'),
          verifiedBy: kaprodiId,
        });
      }

      // 4.C.3 Perolehan HKI PkM (Granted) — 1 row, also linked to `PKM_SEED[0]`.
      for (const seed of HKI_PKM_SEED) {
        const dosenId = dosenIds[seed.dosenIndex];
        const academicYearId = yearIdForOffset(seed.startYearOffset);
        if (!dosenId || !academicYearId) continue;

        const [existingHkiPkm] = await db.select({ id: hkiTable.id }).from(hkiTable).where(and(eq(hkiTable.kind, 'pkm'), eq(hkiTable.judul, seed.judul)));
        if (existingHkiPkm) continue;

        const tridharmaId = seed.pkmIndex !== null ? pkmIds[seed.pkmIndex] ?? null : null;
        await db.insert(hkiTable).values({
          prodiId,
          ownerDosenId: dosenId,
          kind: 'pkm',
          judul: seed.judul,
          jenisId: jenisHkiByLabel.get(seed.jenisLabel) ?? null,
          dosenId,
          academicYearId,
          tridharmaId,
          status: 'verified',
          submittedAt: new Date('2026-02-18T09:00:00Z'),
          submittedBy: adminProdiId,
          verifiedAt: new Date('2026-02-20T10:00:00Z'),
          verifiedBy: kaprodiId,
        });
      }
    }

    // Kriteria 5 (phase 14 — PRD §8.32–§8.33): Sistem Tata Kelola. 5.2 Sarana Pendidikan reuses
    // `PRASARANA_SEED`'s own rows (already ticked `usePendidikan: true` — nothing further needed).
    const jenisTataKelolaOptions = await db.select({ id: refOptionTable.id, label: refOptionTable.label }).from(refOptionTable).where(eq(refOptionTable.type, 'jenis_tata_kelola'));
    const jenisTataKelolaByLabel = new Map(jenisTataKelolaOptions.map((option) => [option.label, option.id]));

    for (const seed of TATA_KELOLA_SEED) {
      const [existingTataKelola] = await db.select({ id: tataKelolaTable.id }).from(tataKelolaTable).where(and(eq(tataKelolaTable.periodId, period.id), eq(tataKelolaTable.namaSistem, seed.namaSistem)));
      if (existingTataKelola) continue;

      const isDraft = seed.status === 'draft';
      const isVerified = seed.status === 'verified';

      await db.insert(tataKelolaTable).values({
        prodiId,
        periodId: period.id,
        jenisId: jenisTataKelolaByLabel.get(seed.jenisLabel) ?? null,
        namaSistem: seed.namaSistem,
        akses: seed.akses,
        unitPengelola: seed.unitPengelola,
        status: seed.status,
        submittedAt: isDraft ? null : new Date('2026-02-18T09:00:00Z'),
        submittedBy: isDraft ? null : adminProdiId,
        verifiedAt: isVerified ? new Date('2026-02-20T10:00:00Z') : null,
        verifiedBy: isVerified ? kaprodiId : null,
      });
    }

    // Kriteria 6 (phase 14 — PRD §8.34): Kesesuaian Visi, Misi — 1 row, draft, per the phase
    // file's own Seed section. A true DB-enforced singleton per period (`visi_misi_period_key`).
    const [existingVisiMisi] = await db.select({ id: visiMisiTable.id }).from(visiMisiTable).where(eq(visiMisiTable.periodId, period.id));
    if (!existingVisiMisi) {
      await db.insert(visiMisiTable).values({
        prodiId,
        periodId: period.id,
        visiPt: '[Visi Perguruan Tinggi]',
        visiUpps: '[Visi UPPS]',
        visiKeilmuanPs: '[Visi Keilmuan Program Studi]',
        misiPt: '[Misi Perguruan Tinggi]',
        misiUpps: '[Misi UPPS]',
        status: 'draft',
      });
    }

    // Pustaka Bukti + Period Attachments + Evidence Links: idempotent pass so `/bukti`, Gambar 1.A,
    // Roadmaps, previews, and ZIP exports have downloadable placeholder files on every run without
    // touching E2E-pinned gaps (Identitas's 3 SK attachments stay empty for `identitas.spec.ts`,
    // and `[Judul Penelitian 5]` stays without evidence for `dashboard.spec.ts`).
    const ensureDemoFile = async (params: { storageKey: string; originalName: string; mime: string; bytes: Buffer }): Promise<string> => {
      const sha256 = createHash('sha256').update(params.bytes).digest('hex');
      await getStorage().put(params.storageKey, params.bytes, params.mime);
      const [existingFile] = await db
        .select({ id: fileTable.id })
        .from(fileTable)
        .where(and(eq(fileTable.prodiId, prodiId), eq(fileTable.sha256, sha256)))
        .limit(1);
      if (existingFile) return existingFile.id;

      const [inserted] = await db
        .insert(fileTable)
        .values({
          prodiId,
          storageKey: params.storageKey,
          originalName: params.originalName,
          mime: params.mime,
          sizeBytes: params.bytes.byteLength,
          sha256,
          uploadedBy: adminProdiId ?? kaprodiId,
        })
        .onConflictDoNothing({ target: [fileTable.prodiId, fileTable.sha256] })
        .returning({ id: fileTable.id });
      if (inserted) return inserted.id;

      const [raced] = await db
        .select({ id: fileTable.id })
        .from(fileTable)
        .where(and(eq(fileTable.prodiId, prodiId), eq(fileTable.sha256, sha256)))
        .limit(1);
      return raced!.id;
    };

    const evidencePdfId = await ensureDemoFile({
      storageKey: `${prodiId}/2026/02/demo-bukti-lkps.pdf`,
      originalName: 'bukti-demo-lkps.pdf',
      mime: 'application/pdf',
      bytes: DEMO_EVIDENCE_PDF_BYTES,
    });
    await ensureDemoFile({
      storageKey: `${prodiId}/2026/02/demo-bukti-belum-tertaut.pdf`,
      originalName: 'bukti-demo-belum-tertaut.pdf',
      mime: 'application/pdf',
      bytes: DEMO_UNLINKED_PDF_BYTES,
    });
    const orgChartPngId = await ensureDemoFile({
      storageKey: `${prodiId}/2026/02/demo-struktur-organisasi.png`,
      originalName: 'struktur-organisasi-demo.png',
      mime: 'image/png',
      bytes: DEMO_ORG_CHART_PNG_BYTES,
    });

    await db
      .insert(periodAttachmentTable)
      .values([
        { periodId: period.id, kind: 'org_chart', fileId: orgChartPngId, createdBy: adminProdiId ?? kaprodiId },
        { periodId: period.id, kind: 'roadmap_penelitian', fileId: evidencePdfId, createdBy: adminProdiId ?? kaprodiId },
        { periodId: period.id, kind: 'roadmap_pkm', fileId: evidencePdfId, createdBy: adminProdiId ?? kaprodiId },
      ])
      .onConflictDoNothing({ target: [periodAttachmentTable.periodId, periodAttachmentTable.kind] });

    const linkValues: { entityType: EntityType; entityId: string; slot: string; fileId: string; createdBy: string | null }[] = [];
    const addLinks = (entityType: EntityType, ids: string[], slots: string[] = ['bukti']) => {
      for (const entityId of ids) {
        for (const slot of slots) {
          linkValues.push({ entityType, entityId, slot, fileId: evidencePdfId, createdBy: adminProdiId ?? kaprodiId });
        }
      }
    };

    const activeStatuses = ['verified', 'submitted'] as const;
    const [
      danaRowsForLink,
      spmiRowsForLink,
      mhsAsalRowsForLink,
      fleksibilitasRowsForLink,
      rekognisiRowsForLink,
      prasaranaRowsForLink,
      tridharmaRowsForLink,
      pengembanganRowsForLink,
      kerjasamaRowsForLink,
      publikasiRowsForLink,
      diseminasiRowsForLink,
      hkiRowsForLink,
      tataKelolaRowsForLink,
    ] = await Promise.all([
      db.select({ id: danaTable.id }).from(danaTable).where(and(eq(danaTable.prodiId, prodiId), inArray(danaTable.status, activeStatuses))),
      db.select({ id: spmiUnitTable.id }).from(spmiUnitTable).where(and(eq(spmiUnitTable.periodId, period.id), inArray(spmiUnitTable.status, activeStatuses))),
      db.select({ id: mhsAsalTable.id }).from(mhsAsalTable).where(and(eq(mhsAsalTable.prodiId, prodiId), inArray(mhsAsalTable.status, activeStatuses))),
      db.select({ id: fleksibilitasTable.id }).from(fleksibilitasTable).where(and(eq(fleksibilitasTable.prodiId, prodiId), inArray(fleksibilitasTable.status, activeStatuses))),
      db.select({ id: rekognisiTable.id }).from(rekognisiTable).where(and(eq(rekognisiTable.prodiId, prodiId), inArray(rekognisiTable.status, activeStatuses))),
      db.select({ id: prasaranaTable.id }).from(prasaranaTable).where(and(eq(prasaranaTable.prodiId, prodiId), inArray(prasaranaTable.status, activeStatuses))),
      db.select({ id: tridharmaTable.id }).from(tridharmaTable).where(and(eq(tridharmaTable.prodiId, prodiId), inArray(tridharmaTable.status, activeStatuses))),
      db.select({ id: pengembanganDtprTable.id }).from(pengembanganDtprTable).where(and(eq(pengembanganDtprTable.prodiId, prodiId), inArray(pengembanganDtprTable.status, activeStatuses))),
      db.select({ id: kerjasamaTable.id }).from(kerjasamaTable).where(and(eq(kerjasamaTable.prodiId, prodiId), inArray(kerjasamaTable.status, activeStatuses))),
      db.select({ id: publikasiTable.id }).from(publikasiTable).where(and(eq(publikasiTable.prodiId, prodiId), inArray(publikasiTable.status, activeStatuses))),
      db.select({ id: diseminasiTable.id }).from(diseminasiTable).where(and(eq(diseminasiTable.prodiId, prodiId), inArray(diseminasiTable.status, activeStatuses))),
      db.select({ id: hkiTable.id }).from(hkiTable).where(and(eq(hkiTable.prodiId, prodiId), inArray(hkiTable.status, activeStatuses))),
      db.select({ id: tataKelolaTable.id }).from(tataKelolaTable).where(and(eq(tataKelolaTable.periodId, period.id), inArray(tataKelolaTable.status, activeStatuses))),
    ]);

    addLinks('dana', danaRowsForLink.map((row) => row.id));
    addLinks('spmi_unit', spmiRowsForLink.map((row) => row.id), ['dokumen_spmi', 'bukti_certified', 'laporan_audit']);
    addLinks('mhs_asal', mhsAsalRowsForLink.map((row) => row.id));
    addLinks('fleksibilitas', fleksibilitasRowsForLink.map((row) => row.id));
    addLinks('rekognisi', rekognisiRowsForLink.map((row) => row.id));
    addLinks('prasarana', prasaranaRowsForLink.map((row) => row.id));
    addLinks('tridharma', tridharmaRowsForLink.map((row) => row.id));
    addLinks('pengembangan_dtpr', pengembanganRowsForLink.map((row) => row.id));
    addLinks('kerjasama', kerjasamaRowsForLink.map((row) => row.id));
    addLinks('publikasi', publikasiRowsForLink.map((row) => row.id));
    addLinks('diseminasi', diseminasiRowsForLink.map((row) => row.id));
    addLinks('hki', hkiRowsForLink.map((row) => row.id));
    addLinks('tata_kelola', tataKelolaRowsForLink.map((row) => row.id));

    if (linkValues.length > 0) {
      await db
        .insert(evidenceLinkTable)
        .values(linkValues)
        .onConflictDoNothing({ target: [evidenceLinkTable.entityType, evidenceLinkTable.entityId, evidenceLinkTable.slot, evidenceLinkTable.fileId] });
    }
  }

  // Link demo users to their Dosen record
  const linkedEmails = USER_DOSEN_LINKS.map((link) => link.email);
  const linkedUsers = await db.select({ id: user.id, email: user.email }).from(user).where(inArray(user.email, linkedEmails));
  const userIdByEmail = new Map(linkedUsers.map((row) => [row.email, row.id]));

  for (const link of USER_DOSEN_LINKS) {
    const userId = userIdByEmail.get(link.email);
    const dosenId = dosenIds[link.dosenIndex];
    if (!userId || !dosenId) continue;
    await db.insert(userDosenTable).values({ userId, dosenId }).onConflictDoNothing({ target: [userDosenTable.userId] });
  }
}
