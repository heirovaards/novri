import { eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { seedReferenceLists } from '../../../db/seed/seed-reference-lists';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { dosenTable } from '../../../db/tables/dosen.table';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { fileTable } from '../../../db/tables/file.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { pengembanganDtprTable } from '../../../db/tables/pengembangan-dtpr.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { updatePengembanganDtprAction } = await import('./update-pengembangan-dtpr.action');

const db = getTestDb();
let prodiId: string;
let ts1Id: string;
let tsId: string;
let tugasBelajarId: string;
let ownDosenId: string;
let otherDosenId: string;

function actor(id: string, roles: SessionUser['roles'], dosenId: string | null = null): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId, mustChangePassword: false };
}

async function insertRow(values: Partial<typeof pengembanganDtprTable.$inferInsert> = {}): Promise<string> {
  const [row] = await db
    .insert(pengembanganDtprTable)
    .values({ prodiId, dosenId: ownDosenId, academicYearId: ts1Id, jenisId: tugasBelajarId, status: 'draft', ...values })
    .returning({ id: pengembanganDtprTable.id });
  return row!.id;
}

async function uploadFile(name: string): Promise<string> {
  const [file] = await db
    .insert(fileTable)
    .values({ prodiId, storageKey: `test/${name}`, originalName: name, mime: 'application/pdf', sizeBytes: 100, sha256: name, uploadedBy: 'kaprodi-pdtpr-u' })
    .returning({ id: fileTable.id });
  return file!.id;
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await db.delete(pengembanganDtprTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  await seedReferenceLists(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;

  const years = await db.select({ id: academicYearTable.id, startYear: academicYearTable.startYear }).from(academicYearTable);
  const byStartYear = new Map(years.map((year) => [year.startYear, year.id]));
  ts1Id = byStartYear.get(2023)!;
  tsId = byStartYear.get(2024)!;

  const [jenis] = await db.select({ id: refOptionTable.id }).from(refOptionTable).where(eq(refOptionTable.type, 'jenis_pengembangan_dtpr')).limit(1);
  tugasBelajarId = jenis!.id;

  await createTestUserRow({ id: 'kaprodi-pdtpr-u', email: 'kaprodi-pdtpr-u@test.local', name: 'Kaprodi PDTPR U' });
  await createTestUserRow({ id: 'adminprodi-pdtpr-u', email: 'adminprodi-pdtpr-u@test.local', name: 'Admin Prodi PDTPR U' });
  await createTestUserRow({ id: 'dtpr-own-pdtpr-u', email: 'dtpr-own-pdtpr-u@test.local', name: 'DTPR Own PDTPR U' });
  await createTestUserRow({ id: 'dtpr-other-pdtpr-u', email: 'dtpr-other-pdtpr-u@test.local', name: 'DTPR Other PDTPR U' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  await db.delete(dosenTable);
  const [own] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019060', nama: 'Dr. Own Upd' }).returning({ id: dosenTable.id });
  const [other] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019061', nama: 'Dr. Other Upd' }).returning({ id: dosenTable.id });
  ownDosenId = own!.id;
  otherDosenId = other!.id;

  await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId: tsId, status: 'open', createdBy: 'kaprodi-pdtpr-u' });

  getSessionUser.mockResolvedValue(actor('kaprodi-pdtpr-u', ['kaprodi']));
});

afterAll(async () => {
  await clearPeriodScopedRows();
  await db.delete(dosenTable);
});

describe('updatePengembanganDtprAction', () => {
  it('rewrites the row and bumps its version', async () => {
    const id = await insertRow();

    const result = await updatePengembanganDtprAction({ intent: 'draft', id, rowVersion: 1, dosenId: ownDosenId, academicYearId: ts1Id, keterangan: 'Diperbarui' });

    expect(result).toMatchObject({ ok: true, data: { id, rowVersion: 2 } });
    const [row] = await db.select().from(pengembanganDtprTable).where(eq(pengembanganDtprTable.id, id));
    expect(row).toMatchObject({ keterangan: 'Diperbarui', rowVersion: 2 });
  });

  it('re-points Nama DTPR to another Dosen, writing the new owner to ownerDosenId too (not just the domain dosenId)', async () => {
    const id = await insertRow();

    const result = await updatePengembanganDtprAction({ intent: 'draft', id, rowVersion: 1, dosenId: otherDosenId, academicYearId: ts1Id });

    expect(result.ok).toBe(true);
    const [row] = await db.select().from(pengembanganDtprTable).where(eq(pengembanganDtprTable.id, id));
    expect(row).toMatchObject({ dosenId: otherDosenId, ownerDosenId: otherDosenId });
  });

  it('clears Keterangan when the user empties it', async () => {
    const id = await insertRow({ keterangan: 'Semula ada isi' });

    await updatePengembanganDtprAction({ intent: 'draft', id, rowVersion: 1, dosenId: ownDosenId, academicYearId: ts1Id, keterangan: '' });

    const [row] = await db.select().from(pengembanganDtprTable).where(eq(pengembanganDtprTable.id, id));
    expect(row?.keterangan).toBeNull();
  });

  it('refuses an update without an id or without a version', async () => {
    const id = await insertRow();

    expect(await updatePengembanganDtprAction({ intent: 'draft', dosenId: ownDosenId, academicYearId: ts1Id })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    expect(await updatePengembanganDtprAction({ intent: 'draft', id, dosenId: ownDosenId, academicYearId: ts1Id })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
  });

  it('refuses a stale version and an unknown id', async () => {
    const id = await insertRow();

    expect(await updatePengembanganDtprAction({ intent: 'draft', id, rowVersion: 7, dosenId: ownDosenId, academicYearId: ts1Id })).toMatchObject({ ok: false, code: 'CONFLICT' });
    expect(await updatePengembanganDtprAction({ intent: 'draft', id: randomUUID(), rowVersion: 1, dosenId: ownDosenId, academicYearId: ts1Id })).toMatchObject({ ok: false, code: 'NOT_FOUND' });
  });

  it('submits a verified row back to submitted when a non-Kaprodi edits it', async () => {
    const id = await insertRow({ status: 'verified' });
    const fileId = await uploadFile('bukti-resubmit.pdf');
    getSessionUser.mockResolvedValue(actor('adminprodi-pdtpr-u', ['admin_prodi']));

    const result = await updatePengembanganDtprAction({ intent: 'submit', id, rowVersion: 1, dosenId: ownDosenId, academicYearId: ts1Id, jenisId: tugasBelajarId, buktiFileIds: [fileId] });

    expect(result).toMatchObject({ ok: true, data: { status: 'submitted' } });
  });

  it('lets a DTPR update their own entry but refuses re-pointing it at another Dosen', async () => {
    const id = await insertRow();
    getSessionUser.mockResolvedValue(actor('dtpr-own-pdtpr-u', ['dtpr'], ownDosenId));

    const own = await updatePengembanganDtprAction({ intent: 'draft', id, rowVersion: 1, dosenId: ownDosenId, academicYearId: ts1Id, keterangan: 'Milik sendiri' });
    expect(own.ok).toBe(true);

    const repointed = await updatePengembanganDtprAction({ intent: 'draft', id, rowVersion: 2, dosenId: otherDosenId, academicYearId: ts1Id });
    expect(repointed).toMatchObject({ ok: false, code: 'FORBIDDEN' });
  });

  it("refuses another DTPR updating someone else's entry", async () => {
    const id = await insertRow();
    getSessionUser.mockResolvedValue(actor('dtpr-other-pdtpr-u', ['dtpr'], otherDosenId));

    const result = await updatePengembanganDtprAction({ intent: 'draft', id, rowVersion: 1, dosenId: ownDosenId, academicYearId: ts1Id });
    expect(result).toMatchObject({ ok: false, code: 'FORBIDDEN' });
  });
});
