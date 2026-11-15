import { asc } from 'drizzle-orm';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { db } from '../../../db/client';

export type AcademicYearOption = { id: string; label: string; startYear: number };

export async function listAcademicYearsQuery(): Promise<AcademicYearOption[]> {
  return db
    .select({ id: academicYearTable.id, label: academicYearTable.label, startYear: academicYearTable.startYear })
    .from(academicYearTable)
    .orderBy(asc(academicYearTable.startYear));
}
