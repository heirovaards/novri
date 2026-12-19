import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { danaTable } from '../../../db/tables/dana.table';
import { dosenTable } from '../../../db/tables/dosen.table';
import { ewmpTable } from '../../../db/tables/ewmp.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { periodTableFlagTable } from '../../../db/tables/period-table-flag.table';
import { prodiTable } from '../../../db/tables/prodi.table';

const { getSessionUser, redirectMock } = vi.hoisted(() => ({
  getSessionUser: vi.fn(),
  redirectMock: vi.fn((path: string) => {
    throw new Error(`NEXT_REDIRECT:${path}`);
  }),
}));

vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));
vi.mock('next/navigation', () => ({ redirect: redirectMock }));

const { getPeriodSubmissionCheckQuery } = await import('./get-period-submission-check.query');

const db = getTestDb();

function makeUser(id: string, prodiId: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: 'Test Actor', email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

describe('getPeriodSubmissionCheckQuery', () => {
  let prodiId: string;
  let tsYearId: string;
  let kaprodiId: string;
  let adminProdiId: string;
  let dosenId: string;

  beforeAll(async () => {
    await seedOrganisation(db);
    await seedAcademicYears(db);

    const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).where(eq(prodiTable.kode, 'SI')).limit(1);
    prodiId = prodi!.id;
    const [year] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
    tsYearId = year!.id;

    kaprodiId = await createTestUserRow({ name: 'Kaprodi Check' });
    adminProdiId = await createTestUserRow({ name: 'Admin Prodi Check' });

    const [dosen] = await db
      .insert(dosenTable)
      .values({
        prodiId,
        nidn: '9917000101',
        nama: '[Dosen Uji Submission Check]',
        pendidikanTerakhir: 'S3',
        jabatanFungsional: 'Lektor',
      })
      .returning({ id: dosenTable.id });
    dosenId = dosen!.id;
  });

  beforeEach(async () => {
    await clearEntryTables();
    redirectMock.mockClear();
  });

  afterAll(async () => {
    await clearEntryTables();
    await db.delete(dosenTable).where(eq(dosenTable.id, dosenId));
  });

  it('redirects callers without period.submit capability', async () => {
    getSessionUser.mockResolvedValue(makeUser(adminProdiId, prodiId, ['admin_prodi']));

    await expect(getPeriodSubmissionCheckQuery()).rejects.toThrow('NEXT_REDIRECT:/forbidden');
  });

  it('returns null when no period exists', async () => {
    getSessionUser.mockResolvedValue(makeUser(kaprodiId, prodiId, ['kaprodi']));

    const result = await getPeriodSubmissionCheckQuery();
    expect(result).toBeNull();
  });

  it('reports incomplete tables grouped by criterion, Identitas status, waiting submitted, warnings, and missing evidence', async () => {
    getSessionUser.mockResolvedValue(makeUser(kaprodiId, prodiId, ['kaprodi']));

    const [period] = await db
      .insert(lkpsPeriodTable)
      .values({ prodiId, tsYearId, status: 'open', createdBy: kaprodiId })
      .returning();

    // Mark 1.A.1 as Nihil -> complete (so completeTables = 1, incompleteTableCount = 30).
    await db.insert(periodTableFlagTable).values({
      periodId: period!.id,
      tableCode: '1.A.1',
      isNihil: true,
      note: 'Nihil untuk uji.',
      updatedBy: kaprodiId,
    });

    // 1.A.2 submitted entry with no evidence (Link Bukti is required -> triggers V-02 + waitingSubmittedCount).
    await db.insert(danaTable).values({
      prodiId,
      kind: 'sumber',
      labelCustom: 'Hibah Uji',
      status: 'submitted',
      createdBy: kaprodiId,
      updatedBy: kaprodiId,
    });

    // 1.A.4 draft EWMP entry with 22 SKS (outside 12..16 range -> V-06 warning, unresolved because draft).
    await db.insert(ewmpTable).values({
      prodiId,
      academicYearId: tsYearId,
      dosenId,
      ownerDosenId: dosenId,
      sksPsSendiri: '18',
      sksPsLainPtSendiri: '0',
      sksPtLain: '0',
      sksPenelitian: '4',
      sksPkm: '0',
      sksManPtSendiri: '0',
      sksManPtLain: '0',
      status: 'draft',
      createdBy: kaprodiId,
      updatedBy: kaprodiId,
    });

    const check = await getPeriodSubmissionCheckQuery();
    expect(check).not.toBeNull();
    if (!check) throw new Error('expected check');

    expect(check.periodId).toBe(period!.id);
    expect(check.totalTables).toBe(31);
    expect(check.completeTables).toBe(1);
    expect(check.incompleteTableCount).toBe(30);
    expect(check.hasGaps).toBe(true);
    expect(check.identitas.overall).toBe('not_started');
    expect(check.identitas.parts).toHaveLength(3);
    expect(check.waitingSubmittedCount).toBe(1);
    expect(check.missingEvidenceCount).toBe(1);
    expect(check.unresolvedWarningCount).toBe(1);

    // Criterion 1 has 1.A.1 complete (Nihil) and 1.A.2 + 1.A.4 incomplete.
    const k1 = check.incompleteByCriterion.find((group) => group.criterion === 1);
    expect(k1?.completeCount).toBe(1);
    expect(k1?.incompleteTables.some((table) => table.code === '1.A.1')).toBe(false);
    const table1a2 = k1?.incompleteTables.find((table) => table.code === '1.A.2');
    expect(table1a2?.submittedCount).toBe(1);
    expect(table1a2?.missingEvidenceCount).toBe(1);
    const table1a4 = k1?.incompleteTables.find((table) => table.code === '1.A.4');
    expect(table1a4?.draftOrReturnedCount).toBe(1);
    expect(table1a4?.unresolvedWarningCount).toBe(1);
  });
});
