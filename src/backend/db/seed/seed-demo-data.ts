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

const USER_DOSEN_LINKS = [
  { email: 'kaprodi@lkps.local', dosenIndex: 0 },
  { email: 'dtpr1@lkps.local', dosenIndex: 1 },
  { email: 'dosen1@lkps.local', dosenIndex: 2 },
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

  // Mitra (3)
  for (const seed of MITRA_SEED) {
    const [existing] = await db.select({ id: mitraTable.id }).from(mitraTable).where(and(eq(mitraTable.prodiId, prodiId), eq(mitraTable.nama, seed.nama)));
    if (existing) continue;
    await db.insert(mitraTable).values({ prodiId, nama: seed.nama, jenisId: jenisMitraByLabel.get(seed.jenisLabel) ?? null, negara: 'Indonesia' });
  }

  // Mata Kuliah (8), each with 1-2 pengampu from the seeded Dosen
  for (const [index, seed] of MATA_KULIAH_SEED.entries()) {
    const [existing] = await db.select({ id: mataKuliahTable.id }).from(mataKuliahTable).where(and(eq(mataKuliahTable.prodiId, prodiId), eq(mataKuliahTable.kode, seed.kode)));
    const mataKuliahId =
      existing?.id ??
      (await db.insert(mataKuliahTable).values({ prodiId, kode: seed.kode, nama: seed.nama, sks: seed.sks, semester: seed.semester }).returning({ id: mataKuliahTable.id }))[0]!.id;

    const pengampuIds = [dosenIds[index % dosenIds.length]!, dosenIds[(index + 1) % dosenIds.length]!];
    for (const dosenId of pengampuIds) {
      await db.insert(mkDosenTable).values({ mataKuliahId, dosenId }).onConflictDoNothing({ target: [mkDosenTable.mataKuliahId, mkDosenTable.dosenId] });
    }
  }

  // Profil Lulusan (3)
  for (const [index, seed] of PROFIL_LULUSAN_SEED.entries()) {
    const [existing] = await db.select({ id: profilLulusanTable.id }).from(profilLulusanTable).where(and(eq(profilLulusanTable.prodiId, prodiId), eq(profilLulusanTable.kode, seed.kode)));
    if (existing) continue;
    await db.insert(profilLulusanTable).values({ prodiId, kode: seed.kode, deskripsi: seed.deskripsi, sort: index });
  }

  // CPL (4) with 2 CPMK each
  for (const [index, seed] of CPL_SEED.entries()) {
    const [existing] = await db.select({ id: cplTable.id }).from(cplTable).where(and(eq(cplTable.prodiId, prodiId), eq(cplTable.kode, seed.kode)));
    const cplId = existing?.id ?? (await db.insert(cplTable).values({ prodiId, kode: seed.kode, deskripsi: seed.deskripsi, sort: index }).returning({ id: cplTable.id }))[0]!.id;

    for (let cpmkIndex = 1; cpmkIndex <= 2; cpmkIndex += 1) {
      const cpmkKode = `CPMK ${cpmkIndex}`;
      const [existingCpmk] = await db.select({ id: cpmkTable.id }).from(cpmkTable).where(and(eq(cpmkTable.cplId, cplId), eq(cpmkTable.kode, cpmkKode)));
      if (existingCpmk) continue;
      await db.insert(cpmkTable).values({ cplId, kode: cpmkKode, deskripsi: `[Deskripsi ${cpmkKode} dari ${seed.kode}]`, sort: cpmkIndex - 1 });
    }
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
