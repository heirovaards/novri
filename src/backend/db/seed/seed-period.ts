import { eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { prodiTable } from '../tables/prodi.table';
import { academicYearTable } from '../tables/academic-year.table';
import { lkpsPeriodTable } from '../tables/lkps-period.table';

const DEMO_TS_START_YEAR = 2025;

export async function seedPeriod(db: NodePgDatabase): Promise<void> {
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  if (!prodi) throw new Error('seedPeriod: no prodi found; run seedOrganisation first.');

  const [tsYear] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, DEMO_TS_START_YEAR)).limit(1);
  if (!tsYear) throw new Error(`seedPeriod: academic year ${DEMO_TS_START_YEAR} not found; run seedAcademicYears first.`);

  await db
    .insert(lkpsPeriodTable)
    .values({ prodiId: prodi.id, tsYearId: tsYear.id, status: 'open' })
    .onConflictDoNothing({ target: [lkpsPeriodTable.prodiId, lkpsPeriodTable.tsYearId] });
}
