import { eq } from 'drizzle-orm';
import { requireCapability } from '../../../auth/require-capability';
import { mitraTable } from '../../../db/tables/mitra.table';
import { db } from '../../../db/client';

export type MitraDetail = { id: string; nama: string; jenisId: string | null; negara: string | null; active: boolean };

export async function getMitraQuery(id: string): Promise<MitraDetail | null> {
  await requireCapability('master.manage');
  const [row] = await db.select().from(mitraTable).where(eq(mitraTable.id, id)).limit(1);
  if (!row) return null;

  return { id: row.id, nama: row.nama, jenisId: row.jenisId, negara: row.negara, active: !row.archivedAt };
}
