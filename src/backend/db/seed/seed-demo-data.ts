import { and, eq, inArray } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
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
import { spmiUnitTable } from '../tables/spmi-unit.table';
import { mhsDataTable } from '../tables/mhs-data.table';
import { mhsAsalTable } from '../tables/mhs-asal.table';
import { mhsAsalTahunTable } from '../tables/mhs-asal-tahun.table';
import { mkPlTable } from '../tables/mk-pl.table';
import { cplPlTable } from '../tables/cpl-pl.table';
import { cpmkMkTable } from '../tables/cpmk-mk.table';
import { kurikulumPemetaanTable } from '../tables/kurikulum-pemetaan.table';
import { lulusanTable } from '../tables/lulusan.table';
import { fleksibilitasTable } from '../tables/fleksibilitas.table';
import { fleksibilitasTahunTable } from '../tables/fleksibilitas-tahun.table';
import { rekognisiTable } from '../tables/rekognisi.table';
import { rekognisiTahunTable } from '../tables/rekognisi-tahun.table';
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

  // Mitra (3)
  for (const seed of MITRA_SEED) {
    const [existing] = await db.select({ id: mitraTable.id }).from(mitraTable).where(and(eq(mitraTable.prodiId, prodiId), eq(mitraTable.nama, seed.nama)));
    if (existing) continue;
    await db.insert(mitraTable).values({ prodiId, nama: seed.nama, jenisId: jenisMitraByLabel.get(seed.jenisLabel) ?? null, negara: 'Indonesia' });
  }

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

    // 1.B Unit SPMI — 1 row, draft.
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
