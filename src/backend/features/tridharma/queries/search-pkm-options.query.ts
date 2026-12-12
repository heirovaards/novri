'use server';

import { and, eq, ilike, isNull } from 'drizzle-orm';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { db } from '../../../db/client';
import { dosenTable } from '../../../db/tables/dosen.table';
import { tridharmaDosenTable } from '../../../db/tables/tridharma-dosen.table';
import { tridharmaTable } from '../../../db/tables/tridharma.table';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';

/**
 * `ketuaNama` is additive: `KerjasamaPkmForm`'s/`HkiPkmForm`'s own optional "PkM terkait" link
 * only ever reads `.label`. `DiseminasiPkmForm`'s required picker is the reason it exists — PRD
 * §8.30's "Provides Nama DTPR (Ketua) and Judul" has to fill both `DerivedField`s the moment a PkM
 * is picked, not only after the row is saved and reloaded.
 */
export type PkmOption = { id: string; label: string; ketuaNama: string };

/**
 * The "PkM terkait" picker on HKI PkM (PRD §8.31) and the required "PkM" picker on Diseminasi
 * (PRD §8.30). Under PRD §5 D-21 every role holds `entries.manage_all`, so every caller sees all
 * prodi PkM rows without per-owner filtering.
 */
export async function searchPkmOptionsQuery(search: string): Promise<PkmOption[]> {
  await requireActorCapability('entries.manage_all');
  const prodiId = await getCurrentProdiId();
  const term = `%${search.trim()}%`;

  const records = await db
    .select({ id: tridharmaTable.id, judul: tridharmaTable.judul, ketuaNama: dosenTable.nama })
    .from(tridharmaTable)
    .innerJoin(tridharmaDosenTable, and(eq(tridharmaDosenTable.tridharmaId, tridharmaTable.id), eq(tridharmaDosenTable.peran, 'ketua')))
    .innerJoin(dosenTable, eq(dosenTable.id, tridharmaDosenTable.dosenId))
    .where(and(eq(tridharmaTable.prodiId, prodiId), eq(tridharmaTable.kind, 'pkm'), isNull(tridharmaTable.deletedAt), ilike(tridharmaTable.judul, term)))
    .orderBy(tridharmaTable.judul)
    .limit(20);

  return records.map((record) => ({ id: record.id, label: record.judul ?? '—', ketuaNama: record.ketuaNama }));
}
