import { and, eq, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import { requireCapability } from '../../../auth/require-capability';
import { db } from '../../../db/client';
import { diseminasiTable } from '../../../db/tables/diseminasi.table';
import { hkiTable } from '../../../db/tables/hki.table';
import { publikasiTable } from '../../../db/tables/publikasi.table';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';

export type LinkedOutputRow = { entityType: 'publikasi' | 'hki' | 'diseminasi'; id: string; label: string; status: EntryStatus };

/**
 * Every live Publikasi, HKI and Diseminasi row that links to one Penelitian/PkM, for the
 * read-only "Publikasi terkait" / "HKI terkait" / "Diseminasi terkait" side-sheet panels (PRD
 * §8.22, §8.28). A Penelitian only ever has linked Publikasi/HKI rows and a PkM only ever has
 * linked Diseminasi/HKI rows — `publikasi.tridharmaId` has no FK to a `kind: 'pkm'` row and vice
 * versa for `diseminasi` — so `LinkedOutputsPanel` can render whichever sections are non-empty
 * without being told which table it is on.
 *
 * Gated on `entries.manage_own`, the same bar as the parent entry's own form: the caller has
 * already proven access to the Penelitian/PkM itself by having its sheet open, so this read-only
 * relationship list is not re-scoped to "own" rows only.
 */
export async function listLinkedOutputsQuery(tridharmaId: string): Promise<LinkedOutputRow[]> {
  await requireCapability('entries.manage_own');
  const prodiId = await getCurrentProdiId();

  const [publikasi, hki, diseminasi] = await Promise.all([
    db
      .select({ id: publikasiTable.id, judul: publikasiTable.judul, status: publikasiTable.status })
      .from(publikasiTable)
      .where(and(eq(publikasiTable.prodiId, prodiId), eq(publikasiTable.tridharmaId, tridharmaId), isNull(publikasiTable.deletedAt))),
    db
      .select({ id: hkiTable.id, judul: hkiTable.judul, status: hkiTable.status })
      .from(hkiTable)
      .where(and(eq(hkiTable.prodiId, prodiId), eq(hkiTable.tridharmaId, tridharmaId), isNull(hkiTable.deletedAt))),
    db
      .select({ id: diseminasiTable.id, bentuk: diseminasiTable.bentuk, status: diseminasiTable.status })
      .from(diseminasiTable)
      .where(and(eq(diseminasiTable.prodiId, prodiId), eq(diseminasiTable.tridharmaId, tridharmaId), isNull(diseminasiTable.deletedAt))),
  ]);

  return [
    ...publikasi.map((row) => ({ entityType: 'publikasi' as const, id: row.id, label: row.judul ?? '—', status: row.status })),
    ...hki.map((row) => ({ entityType: 'hki' as const, id: row.id, label: row.judul ?? '—', status: row.status })),
    ...diseminasi.map((row) => ({ entityType: 'diseminasi' as const, id: row.id, label: row.bentuk ?? '—', status: row.status })),
  ];
}
