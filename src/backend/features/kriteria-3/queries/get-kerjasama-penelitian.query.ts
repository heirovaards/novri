import { and, eq, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { FileRef } from '@shared/types/file-ref.type';
import { requireCapability } from '../../../auth/require-capability';
import { buildOwnershipFilter } from '../../../lkps/workflow/build-ownership-filter';
import { getEntityConfig } from '../../../lkps/workflow/get-entity-config';
import { db } from '../../../db/client';
import { dosenTable } from '../../../db/tables/dosen.table';
import { kerjasamaDanaTable } from '../../../db/tables/kerjasama-dana.table';
import { kerjasamaTable } from '../../../db/tables/kerjasama.table';
import { mitraTable } from '../../../db/tables/mitra.table';
import { listEntryEvidenceQuery } from '../../evidence/queries/list-entry-evidence.query';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';

export type KerjasamaPenelitianDetail = {
  id: string;
  judul: string;
  mitraId: string;
  mitraNama: string;
  /** `null` for a Prodi-owned row. */
  dosenId: string | null;
  dosenNama: string | null;
  dosenNidn: string | null;
  sumberLingkup: 'L' | 'N' | 'I' | null;
  durasiTahun: number | null;
  /** Keyed by `academic_year_id`, matching `yearValuesSchema`; only years with a stored amount appear. */
  pendanaan: Record<string, number | null>;
  buktiFiles: FileRef[];
  status: EntryStatus;
  rowVersion: number;
  returnNote: string | null;
};

/**
 * One row of Tabel 3.C.1 for its form, or `null` when the id is unknown, belongs to another
 * prodi, is the other `kind` (PkM), has been deleted, or — for a DTPR — belongs to another
 * Penanggung Jawab, or is Prodi-owned (`buildOwnershipFilter` narrows this exactly the way it
 * narrows `listKerjasamaPenelitianQuery`, since `kerjasama.ownerMode` is `'dosen_or_prodi'`).
 */
export async function getKerjasamaPenelitianQuery(id: string): Promise<KerjasamaPenelitianDetail | null> {
  const user = await requireCapability('entries.manage_own');
  const prodiId = await getCurrentProdiId();
  const ownershipFilter = buildOwnershipFilter(user, getEntityConfig('kerjasama'));

  const conditions = [eq(kerjasamaTable.id, id), eq(kerjasamaTable.prodiId, prodiId), eq(kerjasamaTable.kind, 'penelitian'), isNull(kerjasamaTable.deletedAt)];
  if (ownershipFilter) conditions.push(ownershipFilter);

  const [row] = await db
    .select({ entry: kerjasamaTable, mitraNama: mitraTable.nama, dosenNama: dosenTable.nama, dosenNidn: dosenTable.nidn })
    .from(kerjasamaTable)
    .leftJoin(mitraTable, eq(mitraTable.id, kerjasamaTable.mitraId))
    .leftJoin(dosenTable, eq(dosenTable.id, kerjasamaTable.ownerDosenId))
    .where(and(...conditions))
    .limit(1);
  if (!row) return null;

  const { entry, mitraNama, dosenNama, dosenNidn } = row;

  const [danaRows, buktiFiles] = await Promise.all([
    db.select({ academicYearId: kerjasamaDanaTable.academicYearId, amountRp: kerjasamaDanaTable.amountRp }).from(kerjasamaDanaTable).where(eq(kerjasamaDanaTable.kerjasamaId, id)),
    listEntryEvidenceQuery('kerjasama', id),
  ]);

  const pendanaan: Record<string, number | null> = {};
  for (const dana of danaRows) pendanaan[dana.academicYearId] = dana.amountRp;

  return {
    id: entry.id,
    judul: entry.judul ?? '',
    mitraId: entry.mitraId ?? '',
    mitraNama: mitraNama ?? '—',
    dosenId: entry.ownerDosenId,
    dosenNama,
    dosenNidn,
    sumberLingkup: entry.sumberLingkup,
    durasiTahun: entry.durasiTahun,
    pendanaan,
    buktiFiles: buktiFiles.filter((file) => file.slot === 'bukti').map(({ id: fileId, name, size, mime }) => ({ id: fileId, name, size, mime })),
    status: entry.status,
    rowVersion: entry.rowVersion,
    returnNote: entry.returnNote,
  };
}
