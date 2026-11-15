import { eq } from 'drizzle-orm';
import { requireCapability } from '../../../auth/require-capability';
import { cplTable } from '../../../db/tables/cpl.table';
import { db } from '../../../db/client';

export type CplDetail = { id: string; kode: string; deskripsi: string; active: boolean };

export async function getCplQuery(id: string): Promise<CplDetail | null> {
  await requireCapability('master.manage');
  const [row] = await db.select().from(cplTable).where(eq(cplTable.id, id)).limit(1);
  if (!row) return null;

  return { id: row.id, kode: row.kode, deskripsi: row.deskripsi, active: !row.archivedAt };
}
