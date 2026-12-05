import { and, eq, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { FileRef } from '@shared/types/file-ref.type';
import { requireCapability } from '../../../auth/require-capability';
import { buildOwnershipFilter } from '../../../lkps/workflow/build-ownership-filter';
import { getEntityConfig } from '../../../lkps/workflow/get-entity-config';
import { db } from '../../../db/client';
import { dosenTable } from '../../../db/tables/dosen.table';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { fileTable } from '../../../db/tables/file.table';
import { publikasiTable } from '../../../db/tables/publikasi.table';
import { tridharmaTable } from '../../../db/tables/tridharma.table';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';

export type PublikasiDetail = {
  id: string;
  dosenId: string;
  dosenNama: string;
  dosenNidn: string;
  judul: string | null;
  jenis: string | null;
  academicYearId: string | null;
  tridharmaId: string | null;
  tridharmaJudul: string | null;
  urlDoi: string | null;
  status: EntryStatus;
  rowVersion: number;
  returnNote: string | null;
  bukti: FileRef[];
};

/**
 * One row of Tabel 3.C.2 for its form, or `null` when the id is unknown, belongs to another
 * prodi, has been deleted, or — for a DTPR — belongs to another Dosen, the same narrowing
 * `getEwmpQuery` documents for its own `buildOwnershipFilter` call.
 */
export async function getPublikasiQuery(id: string): Promise<PublikasiDetail | null> {
  const user = await requireCapability('entries.manage_own');
  const prodiId = await getCurrentProdiId();
  const ownershipFilter = buildOwnershipFilter(user, getEntityConfig('publikasi'));

  const conditions = [eq(publikasiTable.id, id), eq(publikasiTable.prodiId, prodiId), isNull(publikasiTable.deletedAt)];
  if (ownershipFilter) conditions.push(ownershipFilter);

  const [row] = await db
    .select({ entry: publikasiTable, dosenNama: dosenTable.nama, dosenNidn: dosenTable.nidn, tridharmaJudul: tridharmaTable.judul })
    .from(publikasiTable)
    .innerJoin(dosenTable, eq(dosenTable.id, publikasiTable.dosenId))
    .leftJoin(tridharmaTable, eq(tridharmaTable.id, publikasiTable.tridharmaId))
    .where(and(...conditions))
    .limit(1);
  if (!row) return null;

  const { entry, dosenNama, dosenNidn, tridharmaJudul } = row;

  const links = await db
    .select({ id: fileTable.id, name: fileTable.originalName, size: fileTable.sizeBytes, mime: fileTable.mime })
    .from(evidenceLinkTable)
    .innerJoin(fileTable, eq(fileTable.id, evidenceLinkTable.fileId))
    .where(and(eq(evidenceLinkTable.entityType, 'publikasi'), eq(evidenceLinkTable.entityId, id), eq(evidenceLinkTable.slot, 'bukti')));

  return {
    id: entry.id,
    dosenId: entry.dosenId,
    dosenNama,
    dosenNidn,
    judul: entry.judul,
    jenis: entry.jenis,
    academicYearId: entry.academicYearId,
    tridharmaId: entry.tridharmaId,
    tridharmaJudul,
    urlDoi: entry.urlDoi,
    status: entry.status,
    rowVersion: entry.rowVersion,
    returnNote: entry.returnNote,
    bukti: links,
  };
}
