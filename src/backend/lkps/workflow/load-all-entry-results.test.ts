import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ResolvedPeriod } from '@shared/types/period.type';
import { getTestDb } from '../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../db/seed/seed-organisation';
import { seedAcademicYears } from '../../db/seed/seed-academic-years';
import { academicYearTable } from '../../db/tables/academic-year.table';
import { danaTable } from '../../db/tables/dana.table';
import { identitasPengusulTable } from '../../db/tables/identitas-pengusul.table';
import { lkpsPeriodTable } from '../../db/tables/lkps-period.table';
import { periodTableFlagTable } from '../../db/tables/period-table-flag.table';
import { pimpinanUnitTable } from '../../db/tables/pimpinan-unit.table';
import { prodiTable } from '../../db/tables/prodi.table';
import { resolvePeriodYears } from '../../features/period/lib/resolve-period-years';
import { entityRegistry } from './entity-registry';
import { loadAllEntryResults } from './load-all-entry-results';

const db = getTestDb();
let prodiId: string;
let period: ResolvedPeriod;

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  await createTestUserRow({ id: 'load-all-user', email: 'load-all-user@test.local', name: 'Load All User' });

  const [tsYear] = await db.select().from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  await db.delete(periodTableFlagTable);
  await db.delete(pimpinanUnitTable);
  await db.delete(danaTable);
  await clearEntryTables();
  const [row] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId: tsYear!.id, status: 'open', createdBy: 'load-all-user' }).returning();
  period = await resolvePeriodYears(db, row!);
});

beforeEach(async () => {
  await db.delete(periodTableFlagTable);
  await db.delete(pimpinanUnitTable);
  await db.delete(danaTable);
  await db.delete(identitasPengusulTable);
});

afterAll(async () => {
  await db.delete(periodTableFlagTable);
  await db.delete(pimpinanUnitTable);
  await db.delete(danaTable);
  await db.delete(identitasPengusulTable);
  await clearEntryTables();
});

describe('loadAllEntryResults', () => {
  it('returns one entry per registered entity type, Identitas included', async () => {
    const resultsByEntity = await loadAllEntryResults(db, { prodiId, period });

    const entityTypes = new Set(entityRegistry.map((config) => config.entityType));
    expect(resultsByEntity.size).toBe(entityTypes.size);
    for (const entityType of entityTypes) expect(resultsByEntity.has(entityType)).toBe(true);
    expect(resultsByEntity.has('identitas_pengusul')).toBe(true);
  });

  it('loads a row exactly once under its own entity type, with its violations', async () => {
    await db.insert(danaTable).values({ prodiId, kind: 'sumber', labelCustom: 'Hibah Yayasan', status: 'draft' });

    const resultsByEntity = await loadAllEntryResults(db, { prodiId, period });

    const danaResults = resultsByEntity.get('dana') ?? [];
    expect(danaResults).toHaveLength(1);
    expect(danaResults[0]?.row.labelCustom).toBe('Hibah Yayasan');
    expect(danaResults[0]?.violations.length).toBeGreaterThan(0);
  });

  it("checks an Identitas row (no table code of its own) against its own rules, not a borrowed entity's", async () => {
    // Identitas entities have `tableCodes: () => []` — the regression this guards is
    // `runTableRules` silently deriving the wrong `entityType` from a borrowed table code.
    await db.insert(identitasPengusulTable).values({ prodiId, periodId: period.id, perguruanTinggi: 'Universitas Katolik Indonesia Atma Jaya', status: 'draft' });

    const resultsByEntity = await loadAllEntryResults(db, { prodiId, period });

    const identitasResults = resultsByEntity.get('identitas_pengusul') ?? [];
    expect(identitasResults).toHaveLength(1);
    expect(identitasResults[0]?.row.perguruanTinggi).toBe('Universitas Katolik Indonesia Atma Jaya');
    // A real V-01 hit naming an Identitas Pengusul field (e.g. "Nama Program Studi"), not a
    // `dana`/`pimpinan_unit` one — the wrong-entity-type bug would otherwise either report
    // nothing (evidence/rules checked under a mismatched entity) or report an unrelated field.
    expect(identitasResults[0]?.violations.some((violation) => violation.ruleId === 'V-01')).toBe(true);
  });
});
