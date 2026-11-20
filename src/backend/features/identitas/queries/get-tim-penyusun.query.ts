import { and, eq, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import { requireCapability } from '../../../auth/require-capability';
import { db } from '../../../db/client';
import { timPenyusunTable } from '../../../db/tables/tim-penyusun.table';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';

export type TimPenyusunDetail = {
  id: string;
  dosenId: string | null;
  nama: string | null;
  nidn: string | null;
  jabatan: string | null;
  tanggalPengisian: string | null;
  sudahTandaTangan: boolean;
  status: EntryStatus;
  rowVersion: number;
  returnNote: string | null;
};

/** One Tim Penyusun member for its form, or `null` when the id is unknown, foreign or deleted. */
export async function getTimPenyusunQuery(id: string): Promise<TimPenyusunDetail | null> {
  await requireCapability('entries.manage_all');
  const prodiId = await getCurrentProdiId();

  const [row] = await db
    .select()
    .from(timPenyusunTable)
    .where(and(eq(timPenyusunTable.id, id), eq(timPenyusunTable.prodiId, prodiId), isNull(timPenyusunTable.deletedAt)))
    .limit(1);
  if (!row) return null;

  return {
    id: row.id,
    dosenId: row.dosenId,
    nama: row.nama,
    nidn: row.nidn,
    jabatan: row.jabatan,
    tanggalPengisian: row.tanggalPengisian,
    sudahTandaTangan: row.sudahTandaTangan,
    status: row.status,
    rowVersion: row.rowVersion,
    returnNote: row.returnNote,
  };
}
