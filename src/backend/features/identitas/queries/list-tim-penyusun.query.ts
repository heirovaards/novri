import { and, eq, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import { requireCapability } from '../../../auth/require-capability';
import { db } from '../../../db/client';
import { dosenTable } from '../../../db/tables/dosen.table';
import { timPenyusunTable } from '../../../db/tables/tim-penyusun.table';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { getActivePeriodQuery } from '../../period/queries/get-active-period.query';

export type TimPenyusunRow = {
  id: string;
  dosenId: string | null;
  dosenNama: string | null;
  nama: string | null;
  nidn: string | null;
  jabatan: string | null;
  tanggalPengisian: string | null;
  sudahTandaTangan: boolean;
  status: EntryStatus;
  rowVersion: number;
  returnNote: string | null;
};

/**
 * Every live Tim Penyusun member of the active period, in entry order, for `TimPenyusunScreen`.
 *
 * `dosenNama` is the linked lecturer's current name, which is not the same thing as `nama`: the
 * member row stores what was typed, and the instrument's block prints that.
 */
export async function listTimPenyusunQuery(): Promise<TimPenyusunRow[]> {
  await requireCapability('entries.manage_all');
  const period = await getActivePeriodQuery();
  if (!period) return [];

  const prodiId = await getCurrentProdiId();

  const rows = await db
    .select({ entry: timPenyusunTable, dosenNama: dosenTable.nama })
    .from(timPenyusunTable)
    .leftJoin(dosenTable, eq(dosenTable.id, timPenyusunTable.dosenId))
    .where(and(eq(timPenyusunTable.prodiId, prodiId), eq(timPenyusunTable.periodId, period.id), isNull(timPenyusunTable.deletedAt)))
    .orderBy(timPenyusunTable.createdAt);

  return rows.map(({ entry, dosenNama }) => ({
    id: entry.id,
    dosenId: entry.dosenId,
    dosenNama,
    nama: entry.nama,
    nidn: entry.nidn,
    jabatan: entry.jabatan,
    tanggalPengisian: entry.tanggalPengisian,
    sudahTandaTangan: entry.sudahTandaTangan,
    status: entry.status,
    rowVersion: entry.rowVersion,
    returnNote: entry.returnNote,
  }));
}
