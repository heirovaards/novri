import { eq, inArray } from 'drizzle-orm';
import type { ResolvedPeriod, ResolvedYear } from '@shared/types/period.type';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { db } from '../../../db/client';
import { DomainError } from '../../../shared/domain-error';
import { getTsYears } from './get-ts-years';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

type PeriodRow = {
  id: string;
  status: 'open' | 'locked';
  instrumentVersion: string;
  tsYearId: string;
  createdAt: Date;
  lockedAt: Date | null;
};

export async function resolvePeriodYears(tx: typeof db | Tx, period: PeriodRow): Promise<ResolvedPeriod> {
  const [tsYear] = await tx.select({ startYear: academicYearTable.startYear }).from(academicYearTable).where(eq(academicYearTable.id, period.tsYearId)).limit(1);
  if (!tsYear) throw new DomainError('UNEXPECTED', 'Tahun akademik periode tidak ditemukan.');

  const wanted = getTsYears(tsYear.startYear);
  const rows = await tx
    .select({ id: academicYearTable.id, startYear: academicYearTable.startYear })
    .from(academicYearTable)
    .where(
      inArray(
        academicYearTable.startYear,
        wanted.map((year) => year.startYear),
      ),
    );

  const byStartYear = new Map(rows.map((row) => [row.startYear, row.id]));
  const resolved: Record<string, ResolvedYear> = {};
  for (const year of wanted) {
    const id = byStartYear.get(year.startYear);
    if (!id) throw new DomainError('UNEXPECTED', `Tahun akademik ${year.startYear}/${year.startYear + 1} tidak ditemukan.`);
    resolved[year.label] = { id, label: year.label, startYear: year.startYear };
  }

  return {
    id: period.id,
    status: period.status,
    instrumentVersion: period.instrumentVersion,
    createdAt: period.createdAt,
    lockedAt: period.lockedAt,
    ts3: resolved['TS-3']!,
    ts2: resolved['TS-2']!,
    ts1: resolved['TS-1']!,
    ts: resolved['TS']!,
  };
}
