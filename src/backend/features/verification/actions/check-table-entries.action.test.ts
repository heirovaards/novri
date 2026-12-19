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

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { checkTableEntriesAction } = await import('./check-table-entries.action');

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

/** Every SKS column filled, so V-01 has nothing to report and the entry is clean. */
const completeSks = {
  sksPsSendiri: '6.00',
  sksPsLainPtSendiri: '2.00',
  sksPtLain: '0.00',
  sksPenelitian: '3.00',
  sksPkm: '2.00',
  sksManPtSendiri: '1.00',
  sksManPtLain: '0.00',
};

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const years = await db.select({ id: academicYearTable.id }).from(academicYearTable).orderBy(academicYearTable.label).limit(5);
  tsYearId = years[4]!.id;
  await createTestUserRow({ id: 'kaprodi-c', email: 'kaprodi-c@test.local', name: 'Kaprodi C' });
  await createTestUserRow({ id: 'dtpr-c', email: 'dtpr-c@test.local', name: 'DTPR C' });
  await createTestUserRow({ id: 'dosen-c', email: 'dosen-c@test.local', name: 'Dosen C' });
});

beforeEach(async () => {
  await db.delete(ewmpTable);
  await db.delete(pimpinanUnitTable);
  await db.delete(dosenTable);
  await clearEntryTables();

  const [period] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-c' }).returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;
  const [own] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019003', nama: 'Dr. Own' }).returning({ id: dosenTable.id });
  const [other] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019004', nama: 'Dr. Other' }).returning({ id: dosenTable.id });
  ownDosenId = own!.id;
  otherDosenId = other!.id;

  getSessionUser.mockResolvedValue(actor('kaprodi-c', ['kaprodi']));
});

// Clearing only in beforeEach leaves the last test's rows behind, and every later file that
// deletes lkps_period then dies on a live FK — in files this one never touched.
afterAll(async () => {
  await db.delete(ewmpTable);
  await db.delete(pimpinanUnitTable);
  await db.delete(dosenTable);
  await clearEntryTables();
});

describe('checkTableEntriesAction', () => {
  it('reports every entry of the table with its violations', async () => {
    await insertEwmp(ownDosenId);
    await insertEwmp(otherDosenId, completeSks);

    const result = await checkTableEntriesAction({ tableCode: '1.A.4' });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.entries).toHaveLength(2);
    // The half-filled row owes V-01 messages; the complete one owes none.
    const withViolations = result.data.entries.filter((entry) => entry.violations.length > 0);
    expect(withViolations).toHaveLength(1);
    expect(withViolations[0]?.violations.map((violation) => violation.ruleId)).toContain('V-01');
  });

  it('carries a summary per entry so the panel can name the row', async () => {
    await insertEwmp(ownDosenId, completeSks);

    const result = await checkTableEntriesAction({ tableCode: '1.A.4' });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.entries[0]?.summary).toBe('EWMP Dr. Own · TS');
  });

  it('accepts a slug as well as a dotted code', async () => {
    await insertEwmp(ownDosenId, completeSks);

    const result = await checkTableEntriesAction({ tableCode: '1a4' });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.entries).toHaveLength(1);
  });

  it('lets a DTPR check every row in a table including prodi-owned tables (PRD §5 D-21)', async () => {
    await insertEwmp(ownDosenId, completeSks);
    await insertEwmp(otherDosenId, completeSks);
    await db.insert(pimpinanUnitTable).values({ prodiId, periodId, unitKerja: 'UPPS', namaKetua: 'Ketua A' });

    getSessionUser.mockResolvedValue(actor('dtpr-c', ['dtpr'], ownDosenId));
    const ewmpResult = await checkTableEntriesAction({ tableCode: '1.A.4' });
    expect(ewmpResult.ok).toBe(true);
    if (!ewmpResult.ok) return;
    expect(ewmpResult.data.entries).toHaveLength(2);

    const pimpinanResult = await checkTableEntriesAction({ tableCode: '1.A.1' });
    expect(pimpinanResult.ok).toBe(true);
    if (!pimpinanResult.ok) return;
    expect(pimpinanResult.data.entries).toHaveLength(1);
  });

  it('allows Dosen and refuses a roleless session', async () => {
    getSessionUser.mockResolvedValue(actor('dosen-c', ['dosen']));
    expect((await checkTableEntriesAction({ tableCode: '1.A.4' })).ok).toBe(true);

    getSessionUser.mockResolvedValue(actor('dosen-c', []));
    expect(await checkTableEntriesAction({ tableCode: '1.A.4' })).toMatchObject({ ok: false, code: 'FORBIDDEN' });
  });

  it('refuses when there is no session', async () => {
    getSessionUser.mockResolvedValue(null);

    expect(await checkTableEntriesAction({ tableCode: '1.A.4' })).toMatchObject({ ok: false, code: 'UNAUTHENTICATED' });
  });

  it('refuses an unknown table code', async () => {
    expect(await checkTableEntriesAction({ tableCode: '9.Z.9' })).toMatchObject({ ok: false, code: 'NOT_FOUND' });
  });

  it('refuses a locked period and a missing one', async () => {
    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.id, periodId));
    expect(await checkTableEntriesAction({ tableCode: '1.A.4' })).toMatchObject({ ok: false, code: 'PERIOD_LOCKED' });

    await clearEntryTables();
    expect(await checkTableEntriesAction({ tableCode: '1.A.4' })).toMatchObject({ ok: false, code: 'NO_ACTIVE_PERIOD' });
  });
});
