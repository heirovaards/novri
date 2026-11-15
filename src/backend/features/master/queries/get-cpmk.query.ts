import { eq } from 'drizzle-orm';
import { requireCapability } from '../../../auth/require-capability';
import { cpmkTable } from '../../../db/tables/cpmk.table';
import { db } from '../../../db/client';

export type CpmkDetail = { id: string; cplId: string; kode: string; deskripsi: string; active: boolean };

export async function getCpmkQuery(id: string): Promise<CpmkDetail | null> {
  await requireCapability('master.manage');
  const [row] = await db.select().from(cpmkTable).where(eq(cpmkTable.id, id)).limit(1);
  if (!row) return null;

  return { id: row.id, cplId: row.cplId, kode: row.kode, deskripsi: row.deskripsi, active: !row.archivedAt };
}
