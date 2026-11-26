import { and, eq, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { FileRef } from '@shared/types/file-ref.type';
import { requireCapability } from '../../../auth/require-capability';
import { buildOwnershipFilter } from '../../../lkps/workflow/build-ownership-filter';
import { getEntityConfig } from '../../../lkps/workflow/get-entity-config';
import { db } from '../../../db/client';
import { dosenTable } from '../../../db/tables/dosen.table';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { ewmpTable } from '../../../db/tables/ewmp.table';
import { fileTable } from '../../../db/tables/file.table';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';

export type EwmpDetail = {
  id: string;
  dosenId: string;
  /** Read straight into the form's `PersonPicker` so an edit shows who the row already belongs to. */
  dosenNama: string;
  dosenNidn: string;
  sksPsSendiri: number | null;
  sksPsLainPtSendiri: number | null;
  sksPtLain: number | null;
  sksPenelitian: number | null;
  sksPkm: number | null;
  sksManPtSendiri: number | null;
  sksManPtLain: number | null;
  status: EntryStatus;
  rowVersion: number;
  returnNote: string | null;
  bukti: FileRef[];
};

/**
 * One row of Tabel 1.A.4 for its form, or `null` when the id is unknown, belongs to another
 * prodi, has been deleted, or — for a DTPR — belongs to another Dosen (`buildOwnershipFilter`
 * narrows this exactly the way it narrows `listEwmpQuery`, since `ewmp.ownerMode` is `'dosen'`).
 */
export async function getEwmpQuery(id: string): Promise<EwmpDetail | null> {
  const user = await requireCapability('entries.manage_own');
  const prodiId = await getCurrentProdiId();
  const ownershipFilter = buildOwnershipFilter(user, getEntityConfig('ewmp'));

  const conditions = [eq(ewmpTable.id, id), eq(ewmpTable.prodiId, prodiId), isNull(ewmpTable.deletedAt)];
  if (ownershipFilter) conditions.push(ownershipFilter);

  const [row] = await db
    .select({ entry: ewmpTable, dosenNama: dosenTable.nama, dosenNidn: dosenTable.nidn })
    .from(ewmpTable)
    .innerJoin(dosenTable, eq(dosenTable.id, ewmpTable.dosenId))
    .where(and(...conditions))
    .limit(1);
  if (!row) return null;

  const { entry, dosenNama, dosenNidn } = row;

  const links = await db
    .select({ id: fileTable.id, name: fileTable.originalName, size: fileTable.sizeBytes, mime: fileTable.mime })
    .from(evidenceLinkTable)
    .innerJoin(fileTable, eq(fileTable.id, evidenceLinkTable.fileId))
    .where(and(eq(evidenceLinkTable.entityType, 'ewmp'), eq(evidenceLinkTable.entityId, id), eq(evidenceLinkTable.slot, 'bukti')));

  const toNumber = (value: string | null): number | null => (value === null ? null : Number(value));

  return {
    id: entry.id,
    dosenId: entry.dosenId,
    dosenNama,
    dosenNidn,
    sksPsSendiri: toNumber(entry.sksPsSendiri),
    sksPsLainPtSendiri: toNumber(entry.sksPsLainPtSendiri),
    sksPtLain: toNumber(entry.sksPtLain),
    sksPenelitian: toNumber(entry.sksPenelitian),
    sksPkm: toNumber(entry.sksPkm),
    sksManPtSendiri: toNumber(entry.sksManPtSendiri),
    sksManPtLain: toNumber(entry.sksManPtLain),
    status: entry.status,
    rowVersion: entry.rowVersion,
    returnNote: entry.returnNote,
    bukti: links,
  };
}
