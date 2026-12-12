import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { dosenTable } from '../../../db/tables/dosen.table';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { fileTable } from '../../../db/tables/file.table';
import { kerjasamaDanaTable } from '../../../db/tables/kerjasama-dana.table';
import { kerjasamaTable } from '../../../db/tables/kerjasama.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { mitraTable } from '../../../db/tables/mitra.table';
import { prodiTable } from '../../../db/tables/prodi.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { createKerjasamaPenelitianAction } = await import('./create-kerjasama-penelitian.action');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let ts1YearId: string;
let ts2YearId: string;
let periodId: string;
let mitraId: string;
let dtprDosenId: string;

function actor(id: string, roles: SessionUser['roles'], dosenId: string | null = null): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId, mustChangePassword: false };
}

async function uploadFile(name: string): Promise<string> {
  const [file] = await db
    .insert(fileTable)
    .values({ prodiId, storageKey: `test/${name}`, originalName: name, mime: 'application/pdf', sizeBytes: 100, sha256: name, uploadedBy: 'kaprodi-kerjasama-ckp' })
    .returning({ id: fileTable.id });
  return file!.id;
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await db.delete(kerjasamaDanaTable);
  await db.delete(kerjasamaTable);
  // `clearEntryTables` must run before `dosenTable` is cleared: several Phase 12 entities carry a
  // direct FK to Dosen, not only the generic `owner_dosen_id`.
  await clearEntryTables();
  await db.delete(dosenTable);
  await db.delete(mitraTable);
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;

  const [ts] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  const [ts1] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2024)).limit(1);
  const [ts2] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2023)).limit(1);
  tsYearId = ts!.id;
  ts1YearId = ts1!.id;
  ts2YearId = ts2!.id;

  await createTestUserRow({ id: 'kaprodi-kerjasama-ckp', email: 'kaprodi-kerjasama-ckp@test.local', name: 'Kaprodi Kerjasama CKP' });
  await createTestUserRow({ id: 'adminprodi-kerjasama-ckp', email: 'adminprodi-kerjasama-ckp@test.local', name: 'Admin Prodi Kerjasama CKP' });
  await createTestUserRow({ id: 'dtpr-kerjasama-ckp', email: 'dtpr-kerjasama-ckp@test.local', name: 'DTPR Kerjasama CKP' });
  await createTestUserRow({ id: 'dosen-kerjasama-ckp', email: 'dosen-kerjasama-ckp@test.local', name: 'Test dosen-kerjasama-ckp' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  const [period] = await db
    .insert(lkpsPeriodTable)
    .values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-kerjasama-ckp' })
    .returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;

  const [mitra] = await db.insert(mitraTable).values({ prodiId, nama: 'Universitas Mitra', negara: 'Indonesia' }).returning({ id: mitraTable.id });
  mitraId = mitra!.id;
  const [dtprDosen] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019040', nama: 'Dr. DTPR Kerjasama' }).returning({ id: dosenTable.id });
  dtprDosenId = dtprDosen!.id;

  getSessionUser.mockResolvedValue(actor('adminprodi-kerjasama-ckp', ['admin_prodi']));
});

afterAll(clearPeriodScopedRows);

describe('createKerjasamaPenelitianAction', () => {
  it('creates a draft identified by Judul and Mitra alone, prodi-owned', async () => {
    const result = await createKerjasamaPenelitianAction({ intent: 'draft', judul: 'Kerjasama Riset Bersama', mitraId });

    expect(result).toMatchObject({ ok: true, data: { status: 'draft', rowVersion: 1 } });
    const [row] = await db.select().from(kerjasamaTable);
    expect(row).toMatchObject({ prodiId, kind: 'penelitian', judul: 'Kerjasama Riset Bersama', mitraId, ownerDosenId: null });
  });

  it('lets a DTPR create their own row, fixed to their own Dosen', async () => {
    getSessionUser.mockResolvedValue(actor('dtpr-kerjasama-ckp', ['dtpr'], dtprDosenId));

    const result = await createKerjasamaPenelitianAction({ intent: 'draft', judul: 'Kerjasama Riset DTPR', mitraId, dosenId: dtprDosenId });

    expect(result).toMatchObject({ ok: true });
    const [row] = await db.select().from(kerjasamaTable);
    expect(row?.ownerDosenId).toBe(dtprDosenId);
  });

  it('lets a DTPR claim someone else as Penanggung Jawab', async () => {
    const [otherDosen] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019041', nama: 'Dr. Lain' }).returning({ id: dosenTable.id });
    getSessionUser.mockResolvedValue(actor('dtpr-kerjasama-ckp', ['dtpr'], dtprDosenId));

    const result = await createKerjasamaPenelitianAction({ intent: 'draft', judul: 'Kerjasama Riset DTPR', mitraId, dosenId: otherDosen!.id });

    expect(result).toMatchObject({ ok: true });
  });

  it('lets a DTPR leave Penanggung Jawab blank, creating a Prodi-owned row', async () => {
    getSessionUser.mockResolvedValue(actor('dtpr-kerjasama-ckp', ['dtpr'], dtprDosenId));

    const result = await createKerjasamaPenelitianAction({ intent: 'draft', judul: 'Kerjasama Riset DTPR', mitraId });

    expect(result).toMatchObject({ ok: true });
  });

  it('submits once Sumber, Durasi, a funded year and Link Bukti are present, writing kerjasama_dana', async () => {
    const fileId = await uploadFile('bukti-kerjasama.pdf');

    const result = await createKerjasamaPenelitianAction({
      intent: 'submit',
      judul: 'Kerjasama Riset Bersama',
      mitraId,
      sumberLingkup: 'N',
      durasiTahun: 2,
      pendanaan: { [ts2YearId]: 10_000_000, [ts1YearId]: null, [tsYearId]: 20_000_000 },
      buktiFileIds: [fileId],
    });

    expect(result).toMatchObject({ ok: true, data: { status: 'submitted' } });
    if (!result.ok) return;
    const years = await db.select().from(kerjasamaDanaTable).where(eq(kerjasamaDanaTable.kerjasamaId, result.data.id));
    expect(years).toHaveLength(2);
    expect(years.find((year) => year.academicYearId === tsYearId)?.amountRp).toBe(20_000_000);
  });

  it('auto-verifies a Kaprodi’s own submission (D-12)', async () => {
    getSessionUser.mockResolvedValue(actor('kaprodi-kerjasama-ckp', ['kaprodi']));
    const fileId = await uploadFile('bukti-kaprodi.pdf');

    const result = await createKerjasamaPenelitianAction({
      intent: 'submit',
      judul: 'Kerjasama Riset Kaprodi',
      mitraId,
      sumberLingkup: 'L',
      durasiTahun: 1,
      pendanaan: { [tsYearId]: 0 },
      buktiFileIds: [fileId],
    });

    expect(result).toMatchObject({ ok: true, data: { status: 'verified' } });
  });

  it('refuses "Ajukan" without Link Bukti (V-02)', async () => {
    const result = await createKerjasamaPenelitianAction({
      intent: 'submit',
      judul: 'Kerjasama Riset Bersama',
      mitraId,
      sumberLingkup: 'N',
      durasiTahun: 2,
      pendanaan: { [tsYearId]: 0 },
    });

    expect(result).toMatchObject({ ok: false, code: 'VALIDATION_FAILED' });
  });

  it('refuses "Ajukan" with no year funded, at the schema', async () => {
    const result = await createKerjasamaPenelitianAction({
      intent: 'submit',
      judul: 'Kerjasama Riset Bersama',
      mitraId,
      sumberLingkup: 'N',
      durasiTahun: 2,
      pendanaan: { [tsYearId]: null },
      buktiFileIds: [await uploadFile('bukti.pdf')],
    });

    expect(result).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
  });

  it('never writes a Tabel 4.C.1 row: `kind` is fixed to "penelitian" regardless of input', async () => {
    await createKerjasamaPenelitianAction({ intent: 'draft', judul: 'Kerjasama Riset Bersama', mitraId, kind: 'pkm' });

    const [row] = await db.select().from(kerjasamaTable);
    expect(row?.kind).toBe('penelitian');
  });

  it('allows a Dosen and refuses an absent session', async () => {
    getSessionUser.mockResolvedValue(actor('dosen-kerjasama-ckp', ['dosen']));
    expect(await createKerjasamaPenelitianAction({ intent: 'draft', judul: 'Kerjasama Riset Bersama', mitraId })).toMatchObject({ ok: true });

    getSessionUser.mockResolvedValue(null);
    expect(await createKerjasamaPenelitianAction({ intent: 'draft', judul: 'Kerjasama Riset Bersama', mitraId })).toMatchObject({ ok: false, code: 'UNAUTHENTICATED' });
  });

  it('refuses a locked period and a missing one', async () => {
    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.id, periodId));
    expect(await createKerjasamaPenelitianAction({ intent: 'draft', judul: 'Kerjasama Riset Bersama', mitraId })).toMatchObject({ ok: false, code: 'PERIOD_LOCKED' });

    await clearEntryTables();
    expect(await createKerjasamaPenelitianAction({ intent: 'draft', judul: 'Kerjasama Riset Bersama', mitraId })).toMatchObject({ ok: false, code: 'NO_ACTIVE_PERIOD' });
  });
});
