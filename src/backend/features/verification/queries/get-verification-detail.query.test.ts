import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { prodiTable } from '../../../db/tables/prodi.table';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { dosenTable } from '../../../db/tables/dosen.table';
import { ewmpTable } from '../../../db/tables/ewmp.table';
import { pimpinanUnitTable } from '../../../db/tables/pimpinan-unit.table';
import { fileTable } from '../../../db/tables/file.table';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { auditLogTable } from '../../../db/tables/audit-log.table';
import { kurikulumPemetaanTable } from '../../../db/tables/kurikulum-pemetaan.table';
import { mataKuliahTable } from '../../../db/tables/mata-kuliah.table';
import { mkPlTable } from '../../../db/tables/mk-pl.table';
import { profilLulusanTable } from '../../../db/tables/profil-lulusan.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { getVerificationDetailQuery } = await import('./get-verification-detail.query');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let periodId: string;
let dosenId: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId: 'unused', dosenId: null, mustChangePassword: false };
}

async function insertPimpinan(values: Partial<typeof pimpinanUnitTable.$inferInsert> = {}): Promise<string> {
  const [row] = await db
    .insert(pimpinanUnitTable)
    .values({
      prodiId,
      periodId,
      unitKerja: 'UPPS',
      namaKetua: 'Ketua A',
      periodeJabatan: '2024-2028',
      tupoksi: 'Memimpin UPPS',
      status: 'submitted',
      submittedAt: new Date(),
      submittedBy: 'kaprodi-d',
      ...values,
    })
    .returning({ id: pimpinanUnitTable.id });
  return row!.id;
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const years = await db.select({ id: academicYearTable.id }).from(academicYearTable).orderBy(academicYearTable.label).limit(5);
  tsYearId = years[4]!.id;
  await createTestUserRow({ id: 'kaprodi-d', email: 'kaprodi-d@test.local', name: 'Kaprodi D' });
});

beforeEach(async () => {
  await db.delete(evidenceLinkTable);
  await db.delete(ewmpTable);
  await db.delete(pimpinanUnitTable);
  await db.delete(fileTable);
  await db.delete(dosenTable);
  await clearEntryTables();
  await db.delete(auditLogTable);

  const [period] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-d' }).returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;
  const [dosen] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019002', nama: 'Dr. Budi' }).returning({ id: dosenTable.id });
  dosenId = dosen!.id;

  getSessionUser.mockResolvedValue(actor('kaprodi-d', ['kaprodi']));
});

// Clearing only in beforeEach leaves the last test's rows behind, and every later file that
// deletes lkps_period then dies on a live FK — in files this one never touched.
afterAll(async () => {
  await db.delete(evidenceLinkTable);
  await db.delete(ewmpTable);
  await db.delete(pimpinanUnitTable);
  await db.delete(fileTable);
  await db.delete(dosenTable);
  await clearEntryTables();
  await db.delete(auditLogTable);
});

describe('getVerificationDetailQuery', () => {
  it('returns every labelled field in the registry order, with empties as null', async () => {
    const id = await insertPimpinan();

    const detail = await getVerificationDetailQuery('pimpinan_unit', id);

    expect(detail?.fields.map((field) => field.key)).toEqual(['unitKerja', 'dosenId', 'namaKetua', 'periodeJabatan', 'pendidikanTerakhir', 'jabatanFungsional', 'tupoksi']);
    expect(detail?.fields.find((field) => field.key === 'unitKerja')).toEqual({ key: 'unitKerja', label: 'Unit Kerja', value: 'UPPS' });
    // Never filled, so the panel can show "—" rather than the text "null".
    expect(detail?.fields.find((field) => field.key === 'pendidikanTerakhir')?.value).toBeNull();
  });

  it('carries status, rowVersion, table codes and summary', async () => {
    const id = await insertPimpinan();

    const detail = await getVerificationDetailQuery('pimpinan_unit', id);

    expect(detail).toMatchObject({ entityType: 'pimpinan_unit', id, status: 'submitted', rowVersion: 1, tableCodes: ['1.A.1'], summary: 'UPPS · Ketua A', ownerName: 'Kaprodi D' });
  });

  it('resolves a dosen-owned entry to its owner and its year label', async () => {
    const [row] = await db
      .insert(ewmpTable)
      .values({ prodiId, dosenId, academicYearId: tsYearId, ownerDosenId: dosenId, status: 'submitted', submittedAt: new Date(), submittedBy: 'kaprodi-d' })
      .returning({ id: ewmpTable.id });

    const detail = await getVerificationDetailQuery('ewmp', row!.id);

    expect(detail?.ownerName).toBe('Dr. Budi');
    // A year inside the period reads back as its TS label, which is what the instrument speaks.
    expect(detail?.summary).toBe('EWMP Dr. Budi · TS');
  });

  it('lists evidence with its slot label', async () => {
    const id = await insertPimpinan();
    const [file] = await db
      .insert(fileTable)
      .values({ prodiId, storageKey: `${prodiId}/sk.pdf`, originalName: 'sk.pdf', mime: 'application/pdf', sizeBytes: 2048, sha256: randomUUID(), uploadedBy: 'kaprodi-d' })
      .returning({ id: fileTable.id });
    await db.insert(evidenceLinkTable).values({ fileId: file!.id, entityType: 'pimpinan_unit', entityId: id, slot: 'bukti', createdBy: 'kaprodi-d' });

    const detail = await getVerificationDetailQuery('pimpinan_unit', id);

    expect(detail?.evidence).toEqual([{ fileId: file!.id, name: 'sk.pdf', mime: 'application/pdf', sizeBytes: 2048, slot: 'bukti', slotLabel: 'Lampiran internal' }]);
  });

  it('returns the warning notes and the return note', async () => {
    const id = await insertPimpinan({ warningNotes: { 'V-08': 'Jumlah auditor memang dua orang.' }, returnNote: 'Mohon lengkapi tupoksi.' });

    const detail = await getVerificationDetailQuery('pimpinan_unit', id);

    expect(detail?.warningNotes).toEqual([{ ruleId: 'V-08', note: 'Jumlah auditor memang dua orang.' }]);
    expect(detail?.returnNote).toBe('Mohon lengkapi tupoksi.');
  });

  it('returns the entry history newest first', async () => {
    const id = await insertPimpinan();
    await db.insert(auditLogTable).values({ actorUserId: 'kaprodi-d', action: 'submit', entityType: 'pimpinan_unit', entityId: id, prodiId });

    const detail = await getVerificationDetailQuery('pimpinan_unit', id);

    expect(detail?.history.map((entry) => entry.action)).toContain('submit');
  });

  it('returns null for an unknown id and for a soft-deleted entry', async () => {
    const id = await insertPimpinan();
    expect(await getVerificationDetailQuery('pimpinan_unit', randomUUID())).toBeNull();

    await db.update(pimpinanUnitTable).set({ deletedAt: new Date() }).where(eq(pimpinanUnitTable.id, id));
    expect(await getVerificationDetailQuery('pimpinan_unit', id)).toBeNull();
  });

  it('fills the field list from computedFields for an entity whose fields array is empty', async () => {
    await db.delete(mkPlTable);
    await db.delete(mataKuliahTable);
    await db.delete(profilLulusanTable);
    const [mkMapped] = await db.insert(mataKuliahTable).values({ prodiId, kode: 'MK01', nama: 'Terpetakan', sks: 3, semester: 1 }).returning({ id: mataKuliahTable.id });
    const [mkUnmapped] = await db.insert(mataKuliahTable).values({ prodiId, kode: 'MK02', nama: 'Belum', sks: 3, semester: 1 }).returning({ id: mataKuliahTable.id });
    const [pl] = await db.insert(profilLulusanTable).values({ prodiId, kode: 'PL1', deskripsi: 'PL', sort: 1 }).returning({ id: profilLulusanTable.id });
    await db.insert(mkPlTable).values({ mataKuliahId: mkMapped!.id, profilLulusanId: pl!.id });
    const [kp] = await db
      .insert(kurikulumPemetaanTable)
      .values({ periodId, prodiId, status: 'submitted', submittedAt: new Date(), submittedBy: 'kaprodi-d' })
      .returning({ id: kurikulumPemetaanTable.id });

    const detail = await getVerificationDetailQuery('kurikulum_pemetaan', kp!.id);

    expect(detail?.fields).toEqual([
      { key: 'mkCoverage', label: 'Mata Kuliah dipetakan', value: '1 / 2' },
      { key: 'cplCoverage', label: 'CPL dipetakan', value: '0 / 0' },
      { key: 'cpmkCoverage', label: 'CPMK dipetakan', value: '0 / 0' },
      { key: 'mkUnmapped', label: 'Mata Kuliah belum dipetakan', value: 'MK02' },
      { key: 'cplUnmapped', label: 'CPL belum dipetakan', value: null },
      { key: 'cpmkUnmapped', label: 'CPMK belum dipetakan', value: null },
    ]);
    expect(mkUnmapped).toBeTruthy();

    await db.delete(mkPlTable);
    await db.delete(mataKuliahTable);
    await db.delete(profilLulusanTable);
  });

  it('returns null when there is no period', async () => {
    const id = await insertPimpinan();
    await db.delete(pimpinanUnitTable);
    await clearEntryTables();

    expect(await getVerificationDetailQuery('pimpinan_unit', id)).toBeNull();
  });
});
