import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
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
import { publikasiTable } from '../../../db/tables/publikasi.table';
import { tridharmaTable } from '../../../db/tables/tridharma.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { deleteEntryAction } = await import('./delete-entry.action');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let periodId: string;
let ownDosenId: string;
let otherDosenId: string;

function actor(id: string, roles: SessionUser['roles'], dosenId: string | null = null): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId: 'unused', dosenId, mustChangePassword: false };
}

async function insertEwmp(dosenId: string, values: Partial<typeof ewmpTable.$inferInsert> = {}): Promise<string> {
  const [row] = await db
    .insert(ewmpTable)
    .values({ prodiId, dosenId, academicYearId: tsYearId, ownerDosenId: dosenId, status: 'draft', ...values })
    .returning({ id: ewmpTable.id });
  return row!.id;
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const years = await db.select({ id: academicYearTable.id }).from(academicYearTable).orderBy(academicYearTable.label).limit(5);
  tsYearId = years[4]!.id;
  await createTestUserRow({ id: 'kaprodi-del', email: 'kaprodi-del@test.local', name: 'Kaprodi Del' });
  await createTestUserRow({ id: 'adminprodi-del', email: 'adminprodi-del@test.local', name: 'Admin Prodi Del' });
  await createTestUserRow({ id: 'dtpr-del', email: 'dtpr-del@test.local', name: 'DTPR Del' });
  await createTestUserRow({ id: 'dosen-del', email: 'dosen-del@test.local', name: 'Dosen Del' });
});

beforeEach(async () => {
  await db.delete(auditLogTable);
  await db.delete(evidenceLinkTable);
  await db.delete(ewmpTable);
  await db.delete(pimpinanUnitTable);
  await db.delete(fileTable);
  // `clearEntryTables` must run before `dosenTable` is cleared: Phase 12's `publikasi`/`hki`/
  // `tridharma` all carry a direct FK to Dosen, not only the generic `owner_dosen_id`.
  await clearEntryTables();
  await db.delete(dosenTable);

  const [period] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-del' }).returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;
  const [own] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019030', nama: 'Dr. Own' }).returning({ id: dosenTable.id });
  const [other] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019031', nama: 'Dr. Other' }).returning({ id: dosenTable.id });
  ownDosenId = own!.id;
  otherDosenId = other!.id;

  getSessionUser.mockResolvedValue(actor('adminprodi-del', ['admin_prodi']));
});

// Clearing only in beforeEach leaves the last test's rows behind, and every later file that
// deletes lkps_period then dies on a live FK — in files this one never touched.
afterAll(async () => {
  await db.delete(auditLogTable);
  await db.delete(evidenceLinkTable);
  await db.delete(ewmpTable);
  await db.delete(pimpinanUnitTable);
  await db.delete(fileTable);
  await clearEntryTables();
  await db.delete(dosenTable);
});

describe('deleteEntryAction', () => {
  it('soft-deletes rather than removing the row', async () => {
    const id = await insertEwmp(ownDosenId);

    expect((await deleteEntryAction({ entityType: 'ewmp', id, rowVersion: 1 })).ok).toBe(true);

    const [row] = await db.select().from(ewmpTable).where(eq(ewmpTable.id, id));
    expect(row).toBeDefined();
    expect(row?.deletedAt).toBeInstanceOf(Date);
  });

  it('unlinks the evidence but keeps the file in the library', async () => {
    const id = await insertEwmp(ownDosenId);
    const [file] = await db
      .insert(fileTable)
      .values({ prodiId, storageKey: `${prodiId}/bukti.pdf`, originalName: 'bukti.pdf', mime: 'application/pdf', sizeBytes: 512, sha256: randomUUID(), uploadedBy: 'adminprodi-del' })
      .returning({ id: fileTable.id });
    await db.insert(evidenceLinkTable).values({ fileId: file!.id, entityType: 'ewmp', entityId: id, slot: 'bukti', createdBy: 'adminprodi-del' });

    await deleteEntryAction({ entityType: 'ewmp', id, rowVersion: 1 });

    expect(await db.select().from(evidenceLinkTable)).toHaveLength(0);
    expect(await db.select().from(fileTable)).toHaveLength(1);
  });

  it('logs the deletion with the status it had', async () => {
    const id = await insertEwmp(ownDosenId, { status: 'returned', returnNote: 'Mohon diperbaiki dahulu.' });

    await deleteEntryAction({ entityType: 'ewmp', id, rowVersion: 1 });

    // Scoped to this entry: the fixture's own `beforeEach` cleanup is real SQL deletes, and the
    // audit trigger logs one `delete` row for each of them.
    const rows = await db.select().from(auditLogTable).where(and(eq(auditLogTable.action, 'delete'), eq(auditLogTable.entityId, id)));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ actorUserId: 'adminprodi-del', entityType: 'ewmp', meta: { status: 'returned' } });
  });

  it('lets a DTPR delete their own draft', async () => {
    const id = await insertEwmp(ownDosenId);
    getSessionUser.mockResolvedValue(actor('dtpr-del', ['dtpr'], ownDosenId));

    expect((await deleteEntryAction({ entityType: 'ewmp', id, rowVersion: 1 })).ok).toBe(true);
  });

  it('refuses a DTPR on their own submitted or verified row (PRD §7.1)', async () => {
    const submitted = await insertEwmp(ownDosenId, { status: 'submitted', submittedAt: new Date(), submittedBy: 'dtpr-del' });
    const verified = await insertEwmp(otherDosenId, { status: 'verified' });
    getSessionUser.mockResolvedValue(actor('dtpr-del', ['dtpr'], ownDosenId));

    expect(await deleteEntryAction({ entityType: 'ewmp', id: submitted, rowVersion: 1 })).toMatchObject({ ok: false, code: 'FORBIDDEN' });
    // Not theirs either way, so ownership refuses it before the status rule is reached.
    expect(await deleteEntryAction({ entityType: 'ewmp', id: verified, rowVersion: 1 })).toMatchObject({ ok: false, code: 'FORBIDDEN' });

    const rows = await db.select().from(ewmpTable);
    expect(rows.every((row) => row.deletedAt === null)).toBe(true);
  });

  it('lets Admin Prodi delete a submitted row', async () => {
    const id = await insertEwmp(ownDosenId, { status: 'submitted', submittedAt: new Date(), submittedBy: 'dtpr-del' });

    expect((await deleteEntryAction({ entityType: 'ewmp', id, rowVersion: 1 })).ok).toBe(true);
  });

  it('refuses a DTPR on another lecturer’s draft', async () => {
    const id = await insertEwmp(otherDosenId);
    getSessionUser.mockResolvedValue(actor('dtpr-del', ['dtpr'], ownDosenId));

    expect(await deleteEntryAction({ entityType: 'ewmp', id, rowVersion: 1 })).toMatchObject({ ok: false, code: 'FORBIDDEN' });
  });

  it('refuses a DTPR on a prodi-owned entity', async () => {
    const [row] = await db.insert(pimpinanUnitTable).values({ prodiId, periodId, unitKerja: 'UPPS', namaKetua: 'Ketua A' }).returning({ id: pimpinanUnitTable.id });
    getSessionUser.mockResolvedValue(actor('dtpr-del', ['dtpr'], ownDosenId));

    expect(await deleteEntryAction({ entityType: 'pimpinan_unit', id: row!.id, rowVersion: 1 })).toMatchObject({ ok: false, code: 'FORBIDDEN' });
  });

  it('refuses a Dosen and an absent session', async () => {
    const id = await insertEwmp(ownDosenId);

    getSessionUser.mockResolvedValue(actor('dosen-del', ['dosen']));
    expect(await deleteEntryAction({ entityType: 'ewmp', id, rowVersion: 1 })).toMatchObject({ ok: false, code: 'FORBIDDEN' });

    getSessionUser.mockResolvedValue(null);
    expect(await deleteEntryAction({ entityType: 'ewmp', id, rowVersion: 1 })).toMatchObject({ ok: false, code: 'UNAUTHENTICATED' });
  });

  it('refuses a stale rowVersion', async () => {
    const id = await insertEwmp(ownDosenId);

    expect(await deleteEntryAction({ entityType: 'ewmp', id, rowVersion: 3 })).toMatchObject({ ok: false, code: 'CONFLICT' });
    const [row] = await db.select().from(ewmpTable).where(eq(ewmpTable.id, id));
    expect(row?.deletedAt).toBeNull();
  });

  it('refuses an unknown entry and an already-deleted one', async () => {
    const id = await insertEwmp(ownDosenId);
    expect(await deleteEntryAction({ entityType: 'ewmp', id: randomUUID(), rowVersion: 1 })).toMatchObject({ ok: false, code: 'NOT_FOUND' });

    await deleteEntryAction({ entityType: 'ewmp', id, rowVersion: 1 });
    expect(await deleteEntryAction({ entityType: 'ewmp', id, rowVersion: 1 })).toMatchObject({ ok: false, code: 'NOT_FOUND' });
  });

  it('refuses to delete a Penelitian still linked by a live Publikasi (PRD §7.2 rule 4)', async () => {
    const [penelitian] = await db.insert(tridharmaTable).values({ prodiId, kind: 'penelitian', judul: 'Penelitian Tertaut', ownerDosenId: ownDosenId, status: 'draft' }).returning({ id: tridharmaTable.id });
    await db.insert(publikasiTable).values({ prodiId, dosenId: ownDosenId, judul: 'Publikasi Terkait', academicYearId: tsYearId, tridharmaId: penelitian!.id, status: 'draft' });

    expect(await deleteEntryAction({ entityType: 'tridharma', id: penelitian!.id, rowVersion: 1 })).toMatchObject({ ok: false, code: 'IN_USE', message: 'Entri ini masih ditautkan oleh 1 entri lain.' });

    const [row] = await db.select().from(tridharmaTable).where(eq(tridharmaTable.id, penelitian!.id));
    expect(row?.deletedAt).toBeNull();
  });

  it('refuses a locked period and a missing one', async () => {
    const id = await insertEwmp(ownDosenId);

    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.id, periodId));
    expect(await deleteEntryAction({ entityType: 'ewmp', id, rowVersion: 1 })).toMatchObject({ ok: false, code: 'PERIOD_LOCKED' });

    await db.delete(ewmpTable);
    await clearEntryTables();
    expect(await deleteEntryAction({ entityType: 'ewmp', id, rowVersion: 1 })).toMatchObject({ ok: false, code: 'NO_ACTIVE_PERIOD' });
  });
});
