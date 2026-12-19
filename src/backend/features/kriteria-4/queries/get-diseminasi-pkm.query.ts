import { and, eq, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { FileRef } from '@shared/types/file-ref.type';
import { requireCapability } from '../../../auth/require-capability';
import { db } from '../../../db/client';
import { diseminasiTable } from '../../../db/tables/diseminasi.table';
import { dosenTable } from '../../../db/tables/dosen.table';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { fileTable } from '../../../db/tables/file.table';
import { tridharmaTable } from '../../../db/tables/tridharma.table';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';

export type DiseminasiPkmDetail = {
  id: string;
  tridharmaId: string;
  /** Read straight into the form's two `DerivedField`s so re-opening a saved row shows them filled. */
  pkmJudul: string | null;
  dosenNama: string;
  lingkup: 'L' | 'N' | 'I' | null;
  academicYearId: string;
  bentuk: string | null;
  status: EntryStatus;
  rowVersion: number;
  returnNote: string | null;
  bukti: FileRef[];
};

/** One row of Tabel 4.C.2 for its form, or `null` when unknown, another prodi, or deleted. */
export async function getDiseminasiPkmQuery(id: string): Promise<DiseminasiPkmDetail | null> {
  await requireCapability('entries.manage_all');
  const prodiId = await getCurrentProdiId();

  const [row] = await db
    .select({ entry: diseminasiTable, pkmJudul: tridharmaTable.judul, dosenNama: dosenTable.nama })
    .from(diseminasiTable)
    .innerJoin(tridharmaTable, eq(tridharmaTable.id, diseminasiTable.tridharmaId))
    .innerJoin(dosenTable, eq(dosenTable.id, diseminasiTable.ownerDosenId))
    .where(and(eq(diseminasiTable.id, id), eq(diseminasiTable.prodiId, prodiId), isNull(diseminasiTable.deletedAt)))
    .limit(1);
  if (!row) return null;

  const { entry, pkmJudul, dosenNama } = row;

  const links = await db
    .select({ id: fileTable.id, name: fileTable.originalName, size: fileTable.sizeBytes, mime: fileTable.mime })
    .from(evidenceLinkTable)
    .innerJoin(fileTable, eq(fileTable.id, evidenceLinkTable.fileId))
    .where(and(eq(evidenceLinkTable.entityType, 'diseminasi'), eq(evidenceLinkTable.entityId, id), eq(evidenceLinkTable.slot, 'bukti')));

  return {
    id: entry.id,
    tridharmaId: entry.tridharmaId,
    pkmJudul,
    dosenNama,
    lingkup: entry.lingkup,
    academicYearId: entry.academicYearId,
    bentuk: entry.bentuk,
    status: entry.status,
    rowVersion: entry.rowVersion,
    returnNote: entry.returnNote,
    bukti: links,
  };
}
