import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ResolvedPeriod } from '@shared/types/period.type';
import { getTestDb } from '../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../tests/helpers/create-test-user-row';
import { seedAcademicYears } from '../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../db/seed/seed-organisation';
import { academicYearTable } from '../../db/tables/academic-year.table';
import { lkpsPeriodTable } from '../../db/tables/lkps-period.table';
import { prodiTable } from '../../db/tables/prodi.table';
import { resolvePeriodYears } from '../../features/period/lib/resolve-period-years';
import { compileAllTables } from './compile-all-tables';
import { compilerRegistry } from './compiler-registry';
import { lkpsTableRegistry } from '../registry/lkps-table-registry';

/**
 * Phase 14's own completeness check for the whole instrument (the phase file's final step):
 * every one of the 31 official tables has a compiler registered, and `compileAllTables` returns
 * all 31 in instrument order.
 *
 * The phase file names this `tests/integration/compiler-coverage.test.ts`, but
 * `vitest.config.ts`'s own `include` pattern (`src/**` / `scripts/**` only) never runs anything
 * under `tests/` besides `tests/e2e` (which is excluded from `vitest run` anyway) — confirmed by
 * `find tests -iname "*.test.ts"` returning nothing, project-wide. Placed here instead, next to
 * `compiler-registry.ts`, the same "test file beside its source" shape every other test in this
 * project already uses.
 */
const db = getTestDb();
const USER_ID = 'compiler-coverage-cmp';
let prodiId: string;
let period: ResolvedPeriod;

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  await createTestUserRow({ id: USER_ID, email: `${USER_ID}@test.local`, name: 'Compiler Coverage' });

  const [tsYear] = await db.select().from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  await clearEntryTables();
  const [row] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId: tsYear!.id, status: 'open', createdBy: USER_ID }).returning();
  period = await resolvePeriodYears(db, row!);
});

afterAll(clearEntryTables);

describe('compiler coverage', () => {
  it('registers a compiler for every one of the 31 official tables', () => {
    const registered = Object.keys(compilerRegistry).map((key) => key.split(':')[1]);

    expect(lkpsTableRegistry).toHaveLength(31);
    expect(registered.sort()).toEqual(lkpsTableRegistry.map((table) => table.code).sort());
  });

  it('compileAllTables returns all 31 models, in instrument order', async () => {
    const models = await compileAllTables(db, { prodiId, period, mode: 'export' });

    expect(models).toHaveLength(31);
    expect(models.map((model) => model.code)).toEqual(lkpsTableRegistry.map((table) => table.code));
  });
});
