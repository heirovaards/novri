'use server';

import { and, eq, ilike, isNull } from 'drizzle-orm';
import { requireActor } from '../../../auth/require-actor';
import { canPerform } from '@shared/permissions/can-perform';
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
 * The "PkM terkait" picker on HKI PkM (optional link, PRD §8.31) **and** the required "PkM"
 * picker on Diseminasi (PRD §8.30) — the latter is why this filters by ownership and
 * `searchPenelitianOptionsQuery` (its Kriteria 3 twin) does not: a Diseminasi row's entire
 * ownership is *derived* from the PkM picked here (its current Ketua, resolved server-side), so a
 * DTPR picking a PkM they do not lead would silently create a row owned by someone else. Without
 * `entries.manage_all`, restrict to `tridharma` rows this caller owns — `ownerDosenId` **is** the
 * Ketua for `tridharma` (set at create/update), so this is a plain column filter, not a join.
 */
export async function searchPkmOptionsQuery(search: string): Promise<PkmOption[]> {
  const actor = await requireActor();
  const prodiId = await getCurrentProdiId();
  const term = `%${search.trim()}%`;
  const canPickAny = canPerform(actor, 'entries.manage_all');

  const records = await db
    .select({ id: tridharmaTable.id, judul: tridharmaTable.judul, ketuaNama: dosenTable.nama })
    .from(tridharmaTable)
    .innerJoin(tridharmaDosenTable, and(eq(tridharmaDosenTable.tridharmaId, tridharmaTable.id), eq(tridharmaDosenTable.peran, 'ketua')))
    .innerJoin(dosenTable, eq(dosenTable.id, tridharmaDosenTable.dosenId))
    .where(
      and(
        eq(tridharmaTable.prodiId, prodiId),
        eq(tridharmaTable.kind, 'pkm'),
        isNull(tridharmaTable.deletedAt),
        ilike(tridharmaTable.judul, term),
        canPickAny ? undefined : eq(tridharmaTable.ownerDosenId, actor.dosenId ?? ''),
      ),
    )
    .orderBy(tridharmaTable.judul)
    .limit(20);

  return records.map((record) => ({ id: record.id, label: record.judul ?? '—', ketuaNama: record.ketuaNama }));
}
