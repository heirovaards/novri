import { and, eq, inArray } from 'drizzle-orm';
import type { TsLabel } from '@shared/types/period.type';
import { requireCapability } from '../../../auth/require-capability';
import { dosenTable } from '../../../db/tables/dosen.table';
import { dosenYearTable } from '../../../db/tables/dosen-year.table';
import { db } from '../../../db/client';
import { getActivePeriodQuery } from '../../period/queries/get-active-period.query';

export type DosenYearStatus = { academicYearId: string; label: TsLabel; startYear: number; isDtpr: boolean; jabatanStrukturalId: string | null };

export type DosenDetail = {
  id: string;
  nidn: string;
  nama: string;
  pendidikanTerakhir: string | null;
  jabatanFungsional: string | null;
  active: boolean;
  yearStatuses: DosenYearStatus[];
};

export async function getDosenQuery(id: string): Promise<DosenDetail | null> {
  await requireCapability('master.manage');
  const [row] = await db.select().from(dosenTable).where(eq(dosenTable.id, id)).limit(1);
  if (!row) return null;

  const activePeriod = await getActivePeriodQuery();
  const years = activePeriod ? [activePeriod.ts3, activePeriod.ts2, activePeriod.ts1, activePeriod.ts] : [];

  const statusRows = years.length
    ? await db
        .select()
        .from(dosenYearTable)
        .where(
          and(
            eq(dosenYearTable.dosenId, id),
            inArray(
              dosenYearTable.academicYearId,
              years.map((year) => year.id),
            ),
          ),
        )
    : [];
  const byYear = new Map(statusRows.map((status) => [status.academicYearId, status]));

  return {
    id: row.id,
    nidn: row.nidn,
    nama: row.nama,
    pendidikanTerakhir: row.pendidikanTerakhir,
    jabatanFungsional: row.jabatanFungsional,
    active: !row.archivedAt,
    yearStatuses: years.map((year) => ({
      academicYearId: year.id,
      label: year.label,
      startYear: year.startYear,
      isDtpr: byYear.get(year.id)?.isDtpr ?? false,
      jabatanStrukturalId: byYear.get(year.id)?.jabatanStrukturalId ?? null,
    })),
  };
}
