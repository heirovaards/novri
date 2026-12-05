import { and, asc, eq, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { FileRef } from '@shared/types/file-ref.type';
import { requireCapability } from '../../../auth/require-capability';
import { buildOwnershipFilter } from '../../../lkps/workflow/build-ownership-filter';
import { getEntityConfig } from '../../../lkps/workflow/get-entity-config';
import { db } from '../../../db/client';
import { dosenTable } from '../../../db/tables/dosen.table';
import { mahasiswaTable } from '../../../db/tables/mahasiswa.table';
import { tridharmaDanaTable } from '../../../db/tables/tridharma-dana.table';
import { tridharmaDosenTable } from '../../../db/tables/tridharma-dosen.table';
import { tridharmaMahasiswaTable } from '../../../db/tables/tridharma-mahasiswa.table';
import { tridharmaTable } from '../../../db/tables/tridharma.table';
import { listEntryEvidenceQuery } from '../../evidence/queries/list-entry-evidence.query';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';

export type PenelitianPerson = { id: string; nama: string; code: string };

export type PenelitianDetail = {
  id: string;
  judul: string;
  ketua: PenelitianPerson;
  anggota: PenelitianPerson[];
  mahasiswa: PenelitianPerson[];
  jenisHibahId: string | null;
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
 * One row of Tabel 3.A.2 for its form, or `null` when the id is unknown, belongs to another
 * prodi, is the other `kind` (PkM), has been deleted, or — for a DTPR — belongs to another
 * Ketua (`buildOwnershipFilter` narrows this exactly the way it narrows `listPenelitianQuery`,
 * since `tridharma.ownerMode` is `'dosen'`).
 */
export async function getPenelitianQuery(id: string): Promise<PenelitianDetail | null> {
  const user = await requireCapability('entries.manage_own');
  const prodiId = await getCurrentProdiId();
  const ownershipFilter = buildOwnershipFilter(user, getEntityConfig('tridharma'));

  const conditions = [eq(tridharmaTable.id, id), eq(tridharmaTable.prodiId, prodiId), eq(tridharmaTable.kind, 'penelitian'), isNull(tridharmaTable.deletedAt)];
  if (ownershipFilter) conditions.push(ownershipFilter);

  const [row] = await db
    .select()
    .from(tridharmaTable)
    .where(and(...conditions))
    .limit(1);
  if (!row) return null;

  const [dosenRows, mahasiswaRows, danaRows, buktiFiles] = await Promise.all([
    db
      .select({ dosenId: tridharmaDosenTable.dosenId, peran: tridharmaDosenTable.peran, nama: dosenTable.nama, nidn: dosenTable.nidn })
      .from(tridharmaDosenTable)
      .innerJoin(dosenTable, eq(dosenTable.id, tridharmaDosenTable.dosenId))
      .where(eq(tridharmaDosenTable.tridharmaId, id))
      .orderBy(asc(dosenTable.nama)),
    db
      .select({ mahasiswaId: tridharmaMahasiswaTable.mahasiswaId, nama: mahasiswaTable.nama, nim: mahasiswaTable.nim })
      .from(tridharmaMahasiswaTable)
      .innerJoin(mahasiswaTable, eq(mahasiswaTable.id, tridharmaMahasiswaTable.mahasiswaId))
      .where(eq(tridharmaMahasiswaTable.tridharmaId, id))
      .orderBy(asc(mahasiswaTable.nama)),
    db.select({ academicYearId: tridharmaDanaTable.academicYearId, amountRp: tridharmaDanaTable.amountRp }).from(tridharmaDanaTable).where(eq(tridharmaDanaTable.tridharmaId, id)),
    listEntryEvidenceQuery('tridharma', id),
  ]);

  const ketua = dosenRows.find((dosen) => dosen.peran === 'ketua');
  if (!ketua) return null;

  const pendanaan: Record<string, number | null> = {};
  for (const dana of danaRows) pendanaan[dana.academicYearId] = dana.amountRp;

  return {
    id: row.id,
    judul: row.judul ?? '',
    ketua: { id: ketua.dosenId, nama: ketua.nama, code: ketua.nidn },
    anggota: dosenRows.filter((dosen) => dosen.peran === 'anggota').map((dosen) => ({ id: dosen.dosenId, nama: dosen.nama, code: dosen.nidn })),
    mahasiswa: mahasiswaRows.map((mahasiswa) => ({ id: mahasiswa.mahasiswaId, nama: mahasiswa.nama, code: mahasiswa.nim })),
    jenisHibahId: row.jenisHibahId,
    sumberLingkup: row.sumberLingkup,
    durasiTahun: row.durasiTahun,
    pendanaan,
    buktiFiles: buktiFiles.filter((file) => file.slot === 'bukti').map(({ id, name, size, mime }) => ({ id, name, size, mime })),
    status: row.status,
    rowVersion: row.rowVersion,
    returnNote: row.returnNote,
  };
}
