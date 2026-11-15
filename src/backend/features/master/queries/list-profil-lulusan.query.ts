import { asc, eq } from 'drizzle-orm';
import { requireCapability } from '../../../auth/require-capability';
import { profilLulusanTable } from '../../../db/tables/profil-lulusan.table';
import { db } from '../../../db/client';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';

export type ProfilLulusanRow = { id: string; kode: string; deskripsi: string; active: boolean };

export async function listProfilLulusanQuery(): Promise<ProfilLulusanRow[]> {
  await requireCapability('master.manage');
  const prodiId = await getCurrentProdiId();

  const rows = await db.select().from(profilLulusanTable).where(eq(profilLulusanTable.prodiId, prodiId)).orderBy(asc(profilLulusanTable.sort));

  return rows.map((row) => ({ id: row.id, kode: row.kode, deskripsi: row.deskripsi, active: !row.archivedAt }));
}
