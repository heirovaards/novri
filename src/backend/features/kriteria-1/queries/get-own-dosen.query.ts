import { eq } from 'drizzle-orm';
import { requireCapability } from '../../../auth/require-capability';
import { db } from '../../../db/client';
import { dosenTable } from '../../../db/tables/dosen.table';

export type OwnDosenOption = { id: string; nama: string; nidn: string };

/**
 * The signed-in user's own linked Dosen — just enough to show a read-only "Nama DTPR" label on
 * Tabel 1.A.4's form, since PRD §8.8 fixes a DTPR to themselves rather than offering them a
 * picker. `Table1a4EwmpScreen` calls this only when the caller lacks `entries.manage_all` (a
 * Kaprodi/Admin Prodi gets the full picker instead and never needs this).
 *
 * `null` when the caller has no linked Dosen — a defensive case `assertEntryAccess` would also
 * refuse on write, since a DTPR row's ownership check requires `user.dosenId`.
 */
export async function getOwnDosenQuery(): Promise<OwnDosenOption | null> {
  const user = await requireCapability('entries.manage_own');
  if (!user.dosenId) return null;

  const [row] = await db.select({ id: dosenTable.id, nama: dosenTable.nama, nidn: dosenTable.nidn }).from(dosenTable).where(eq(dosenTable.id, user.dosenId)).limit(1);
  return row ?? null;
}
