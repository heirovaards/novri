import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { prodiTable } from '../../../db/tables/prodi.table';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { fileTable } from '../../../db/tables/file.table';
import { periodAttachmentTable } from '../../../db/tables/period-attachment.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { savePeriodAttachmentAction } = await import('./save-period-attachment.action');
const { removePeriodAttachmentAction } = await import('./remove-period-attachment.action');
const { getPeriodAttachmentQuery } = await import('../queries/get-period-attachment.query');

const db = getTestDb();
let prodiId: string;
let yearId: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId: 'unused', dosenId: null, mustChangePassword: false };
}

async function makeFile(name: string): Promise<string> {
  const [row] = await db
    .insert(fileTable)
    .values({ prodiId, storageKey: `${prodiId}/${name}`, originalName: name, mime: 'application/pdf', sizeBytes: 10, sha256: randomUUID(), uploadedBy: 'kaprodi-p' })
    .returning({ id: fileTable.id });
  return row!.id;
}

async function openPeriod(): Promise<string> {
  const [row] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId: yearId, status: 'open', createdBy: 'kaprodi-p' }).returning({ id: lkpsPeriodTable.id });
  return row!.id;
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  // Not the earliest year: resolvePeriodYears needs TS-1, TS-2 and TS-3 to exist behind it.
  const years = await db.select({ id: academicYearTable.id }).from(academicYearTable).orderBy(academicYearTable.label).limit(5);
  yearId = years[4]!.id;
  await createTestUserRow({ id: 'kaprodi-p', email: 'kaprodi-p@test.local', name: 'Kaprodi P' });
  await createTestUserRow({ id: 'dtpr-p', email: 'dtpr-p@test.local', name: 'DTPR P' });
});

beforeEach(async () => {
  await db.delete(periodAttachmentTable);
  await clearEntryTables();
  await db.delete(fileTable);
  getSessionUser.mockResolvedValue(actor('kaprodi-p', ['kaprodi']));
});

describe('savePeriodAttachmentAction', () => {
  it('attaches a file to the active period', async () => {
    await openPeriod();
    const fileId = await makeFile('bagan.pdf');

    expect((await savePeriodAttachmentAction({ kind: 'org_chart', fileId })).ok).toBe(true);

    const rows = await db.select().from(periodAttachmentTable);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ kind: 'org_chart', fileId, createdBy: 'kaprodi-p' });
  });

  it('replaces the previous file for the same kind', async () => {
    await openPeriod();
    const first = await makeFile('bagan-lama.pdf');
    const second = await makeFile('bagan-baru.pdf');

    await savePeriodAttachmentAction({ kind: 'org_chart', fileId: first });
    await savePeriodAttachmentAction({ kind: 'org_chart', fileId: second });

    const rows = await db.select().from(periodAttachmentTable);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.fileId).toBe(second);
  });

  it('keeps different kinds side by side', async () => {
    await openPeriod();
    await savePeriodAttachmentAction({ kind: 'org_chart', fileId: await makeFile('bagan.pdf') });
    await savePeriodAttachmentAction({ kind: 'roadmap_penelitian', fileId: await makeFile('roadmap.pdf') });

    expect(await db.select().from(periodAttachmentTable)).toHaveLength(2);
  });

  it('refuses when no period exists', async () => {
    const fileId = await makeFile('bagan.pdf');
    expect(await savePeriodAttachmentAction({ kind: 'org_chart', fileId })).toMatchObject({ ok: false, code: 'NO_ACTIVE_PERIOD' });
  });

  it('refuses when the period is locked', async () => {
    const periodId = await openPeriod();
    await db.update(lkpsPeriodTable).set({ status: 'locked' }).where(eq(lkpsPeriodTable.id, periodId));
    const fileId = await makeFile('bagan.pdf');

    expect(await savePeriodAttachmentAction({ kind: 'org_chart', fileId })).toMatchObject({ ok: false, code: 'PERIOD_LOCKED' });
  });

  it('allows DTPR (PRD §5 D-21) and refuses a caller with no roles', async () => {
    await openPeriod();
    const fileId = await makeFile('bagan.pdf');

    getSessionUser.mockResolvedValue(actor('dtpr-p', []));
    expect(await savePeriodAttachmentAction({ kind: 'org_chart', fileId })).toMatchObject({ ok: false, code: 'FORBIDDEN' });

    getSessionUser.mockResolvedValue(actor('dtpr-p', ['dtpr']));
    expect((await savePeriodAttachmentAction({ kind: 'org_chart', fileId })).ok).toBe(true);
  });

  it('refuses an unknown file', async () => {
    await openPeriod();
    expect(await savePeriodAttachmentAction({ kind: 'org_chart', fileId: randomUUID() })).toMatchObject({ ok: false, code: 'NOT_FOUND' });
  });

  it('refuses an unknown kind', async () => {
    await openPeriod();
    const fileId = await makeFile('bagan.pdf');
    expect((await savePeriodAttachmentAction({ kind: 'bukan_kind', fileId })).ok).toBe(false);
  });
});

describe('removePeriodAttachmentAction', () => {
  it('detaches without deleting the file', async () => {
    await openPeriod();
    const fileId = await makeFile('bagan.pdf');
    await savePeriodAttachmentAction({ kind: 'org_chart', fileId });

    expect((await removePeriodAttachmentAction({ kind: 'org_chart' })).ok).toBe(true);
    expect(await db.select().from(periodAttachmentTable)).toHaveLength(0);
    expect(await db.select().from(fileTable)).toHaveLength(1);
  });
});

describe('getPeriodAttachmentQuery', () => {
  it('returns the attached file', async () => {
    await openPeriod();
    const fileId = await makeFile('bagan.pdf');
    await savePeriodAttachmentAction({ kind: 'org_chart', fileId });

    expect(await getPeriodAttachmentQuery('org_chart')).toMatchObject({ id: fileId, name: 'bagan.pdf', mime: 'application/pdf' });
  });

  it('returns null for a kind with nothing attached', async () => {
    await openPeriod();
    expect(await getPeriodAttachmentQuery('roadmap_pkm')).toBeNull();
  });

  it('returns null when there is no period', async () => {
    expect(await getPeriodAttachmentQuery('org_chart')).toBeNull();
  });
});
