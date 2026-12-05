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
import { pengembanganDtprTable } from '../../../db/tables/pengembangan-dtpr.table';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';

export type PengembanganDtprDetail = {
  id: string;
  dosenId: string;
  /** Read straight into the form's `PersonPicker` so an edit shows who the row already belongs to. */
  dosenNama: string;
  dosenNidn: string;
  jenisId: string | null;
  academicYearId: string;
  keterangan: string | null;
  status: EntryStatus;
  rowVersion: number;
  returnNote: string | null;
  bukti: FileRef[];
};

/**
 * One row of Tabel 3.A.3 for its form, or `null` when the id is unknown, belongs to another
 * prodi, has been deleted, or — for a DTPR — belongs to another Dosen (`buildOwnershipFilter`
 * narrows this exactly the way it narrows `getEwmpQuery`, since `pengembangan_dtpr.ownerMode` is
 * `'dosen'`).
 */
export async function getPengembanganDtprQuery(id: string): Promise<PengembanganDtprDetail | null> {
  const user = await requireCapability('entries.manage_own');
  const prodiId = await getCurrentProdiId();
  const ownershipFilter = buildOwnershipFilter(user, getEntityConfig('pengembangan_dtpr'));

  const conditions = [eq(pengembanganDtprTable.id, id), eq(pengembanganDtprTable.prodiId, prodiId), isNull(pengembanganDtprTable.deletedAt)];
  if (ownershipFilter) conditions.push(ownershipFilter);

  const [row] = await db
    .select({ entry: pengembanganDtprTable, dosenNama: dosenTable.nama, dosenNidn: dosenTable.nidn })
    .from(pengembanganDtprTable)
    .innerJoin(dosenTable, eq(dosenTable.id, pengembanganDtprTable.dosenId))
    .where(and(...conditions))
    .limit(1);
  if (!row) return null;

  const { entry, dosenNama, dosenNidn } = row;

  const links = await db
    .select({ id: fileTable.id, name: fileTable.originalName, size: fileTable.sizeBytes, mime: fileTable.mime })
    .from(evidenceLinkTable)
    .innerJoin(fileTable, eq(fileTable.id, evidenceLinkTable.fileId))
    .where(and(eq(evidenceLinkTable.entityType, 'pengembangan_dtpr'), eq(evidenceLinkTable.entityId, id), eq(evidenceLinkTable.slot, 'bukti')));

  return {
    id: entry.id,
    dosenId: entry.dosenId,
    dosenNama,
    dosenNidn,
    jenisId: entry.jenisId,
    academicYearId: entry.academicYearId,
    keterangan: entry.keterangan,
    status: entry.status,
    rowVersion: entry.rowVersion,
    returnNote: entry.returnNote,
    bukti: links,
  };
}
