import { eq } from 'drizzle-orm';
import { requireCapability } from '../../../auth/require-capability';
import { profilLulusanTable } from '../../../db/tables/profil-lulusan.table';
import { db } from '../../../db/client';

export type ProfilLulusanDetail = { id: string; kode: string; deskripsi: string; active: boolean };

export async function getProfilLulusanQuery(id: string): Promise<ProfilLulusanDetail | null> {
  await requireCapability('master.manage');
  const [row] = await db.select().from(profilLulusanTable).where(eq(profilLulusanTable.id, id)).limit(1);
  if (!row) return null;

  return { id: row.id, kode: row.kode, deskripsi: row.deskripsi, active: !row.archivedAt };
}
