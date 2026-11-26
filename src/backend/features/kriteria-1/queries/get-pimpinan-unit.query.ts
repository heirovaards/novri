import { and, eq, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import { requireCapability } from '../../../auth/require-capability';
import { db } from '../../../db/client';
import { pimpinanUnitTable } from '../../../db/tables/pimpinan-unit.table';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';

export type PimpinanUnitDetail = {
  id: string;
  unitKerja: string | null;
  dosenId: string | null;
  namaKetua: string | null;
  periodeJabatan: string | null;
  pendidikanTerakhir: string | null;
  jabatanFungsional: string | null;
  tupoksi: string | null;
  status: EntryStatus;
  rowVersion: number;
  returnNote: string | null;
};

/**
 * One row of Tabel 1.A.1 for its form, or `null` when the id is unknown, belongs to another prodi
 * or has been deleted.
 */
export async function getPimpinanUnitQuery(id: string): Promise<PimpinanUnitDetail | null> {
  await requireCapability('entries.manage_all');
  const prodiId = await getCurrentProdiId();

  const [row] = await db
    .select()
    .from(pimpinanUnitTable)
    .where(and(eq(pimpinanUnitTable.id, id), eq(pimpinanUnitTable.prodiId, prodiId), isNull(pimpinanUnitTable.deletedAt)))
    .limit(1);
  if (!row) return null;

  return {
    id: row.id,
    unitKerja: row.unitKerja,
    dosenId: row.dosenId,
    namaKetua: row.namaKetua,
    periodeJabatan: row.periodeJabatan,
    pendidikanTerakhir: row.pendidikanTerakhir,
    jabatanFungsional: row.jabatanFungsional,
    tupoksi: row.tupoksi,
    status: row.status,
    rowVersion: row.rowVersion,
    returnNote: row.returnNote,
  };
}
