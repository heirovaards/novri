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
import { hkiTable } from '../../../db/tables/hki.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';
import { tridharmaTable } from '../../../db/tables/tridharma.table';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';

export type HkiPenelitianDetail = {
  id: string;
  dosenId: string;
  dosenNama: string;
  dosenNidn: string;
  judul: string | null;
  jenisId: string | null;
  jenisLabel: string | null;
  academicYearId: string | null;
  tridharmaId: string | null;
  tridharmaJudul: string | null;
  status: EntryStatus;
  rowVersion: number;
  returnNote: string | null;
  bukti: FileRef[];
};

/**
 * One row of Tabel 3.C.3 (`kind: 'penelitian'`) for its form, or `null` when the id is unknown,
 * belongs to another prodi or `kind`, has been deleted, or — for a DTPR — belongs to another
 * Dosen, the same narrowing `getPublikasiQuery` documents.
 */
export async function getHkiPenelitianQuery(id: string): Promise<HkiPenelitianDetail | null> {
  const user = await requireCapability('entries.manage_own');
  const prodiId = await getCurrentProdiId();
  const ownershipFilter = buildOwnershipFilter(user, getEntityConfig('hki'));

  const conditions = [eq(hkiTable.id, id), eq(hkiTable.prodiId, prodiId), eq(hkiTable.kind, 'penelitian'), isNull(hkiTable.deletedAt)];
  if (ownershipFilter) conditions.push(ownershipFilter);

  const [row] = await db
    .select({ entry: hkiTable, dosenNama: dosenTable.nama, dosenNidn: dosenTable.nidn, jenisLabel: refOptionTable.label, tridharmaJudul: tridharmaTable.judul })
    .from(hkiTable)
    .innerJoin(dosenTable, eq(dosenTable.id, hkiTable.dosenId))
    .leftJoin(refOptionTable, eq(refOptionTable.id, hkiTable.jenisId))
    .leftJoin(tridharmaTable, eq(tridharmaTable.id, hkiTable.tridharmaId))
    .where(and(...conditions))
    .limit(1);
  if (!row) return null;

  const { entry, dosenNama, dosenNidn, jenisLabel, tridharmaJudul } = row;

  const links = await db
    .select({ id: fileTable.id, name: fileTable.originalName, size: fileTable.sizeBytes, mime: fileTable.mime })
    .from(evidenceLinkTable)
    .innerJoin(fileTable, eq(fileTable.id, evidenceLinkTable.fileId))
    .where(and(eq(evidenceLinkTable.entityType, 'hki'), eq(evidenceLinkTable.entityId, id), eq(evidenceLinkTable.slot, 'bukti')));

  return {
    id: entry.id,
    dosenId: entry.dosenId,
    dosenNama,
    dosenNidn,
    judul: entry.judul,
    jenisId: entry.jenisId,
    jenisLabel,
    academicYearId: entry.academicYearId,
    tridharmaId: entry.tridharmaId,
    tridharmaJudul,
    status: entry.status,
    rowVersion: entry.rowVersion,
    returnNote: entry.returnNote,
    bukti: links,
  };
}
