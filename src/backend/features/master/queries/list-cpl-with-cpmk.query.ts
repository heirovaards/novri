import { asc, eq, inArray } from 'drizzle-orm';
import { requireCapability } from '../../../auth/require-capability';
import { cplTable } from '../../../db/tables/cpl.table';
import { cpmkTable } from '../../../db/tables/cpmk.table';
import { db } from '../../../db/client';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';

export type CpmkRow = { id: string; kode: string; deskripsi: string; active: boolean };
export type CplWithCpmkRow = { id: string; kode: string; deskripsi: string; active: boolean; cpmk: CpmkRow[] };

export async function listCplWithCpmkQuery(): Promise<CplWithCpmkRow[]> {
  await requireCapability('master.manage');
  const prodiId = await getCurrentProdiId();

  const cplRows = await db.select().from(cplTable).where(eq(cplTable.prodiId, prodiId)).orderBy(asc(cplTable.sort));
  if (cplRows.length === 0) return [];

  const cpmkRows = await db
    .select()
    .from(cpmkTable)
    .where(
      inArray(
        cpmkTable.cplId,
        cplRows.map((row) => row.id),
      ),
    )
    .orderBy(asc(cpmkTable.sort));

  const cpmkByCpl = new Map<string, CpmkRow[]>();
  for (const row of cpmkRows) {
    const list = cpmkByCpl.get(row.cplId) ?? [];
    list.push({ id: row.id, kode: row.kode, deskripsi: row.deskripsi, active: !row.archivedAt });
    cpmkByCpl.set(row.cplId, list);
  }

  return cplRows.map((row) => ({
    id: row.id,
    kode: row.kode,
    deskripsi: row.deskripsi,
    active: !row.archivedAt,
    cpmk: cpmkByCpl.get(row.id) ?? [],
  }));
}
