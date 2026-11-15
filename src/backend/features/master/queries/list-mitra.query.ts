import { eq } from 'drizzle-orm';
import { requireCapability } from '../../../auth/require-capability';
import { mitraTable } from '../../../db/tables/mitra.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';
import { db } from '../../../db/client';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';

export type MitraRow = { id: string; nama: string; jenisLabel: string | null; negara: string | null; active: boolean };

export async function listMitraQuery(): Promise<MitraRow[]> {
  await requireCapability('master.manage');
  const prodiId = await getCurrentProdiId();

  const rows = await db
    .select({ id: mitraTable.id, nama: mitraTable.nama, jenisLabel: refOptionTable.label, negara: mitraTable.negara, archivedAt: mitraTable.archivedAt })
    .from(mitraTable)
    .leftJoin(refOptionTable, eq(refOptionTable.id, mitraTable.jenisId))
    .where(eq(mitraTable.prodiId, prodiId))
    .orderBy(mitraTable.nama);

  return rows.map((row) => ({ ...row, active: !row.archivedAt }));
}
