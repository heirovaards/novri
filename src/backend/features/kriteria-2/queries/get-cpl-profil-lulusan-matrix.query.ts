import { and, asc, eq, isNull } from 'drizzle-orm';
import { requireCapability } from '../../../auth/require-capability';
import { db } from '../../../db/client';
import { cplTable } from '../../../db/tables/cpl.table';
import { cplPlTable } from '../../../db/tables/cpl-pl.table';
import { profilLulusanTable } from '../../../db/tables/profil-lulusan.table';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';

export type CplProfilLulusanMatrixRow = { id: string; kode: string; deskripsi: string };
export type CplProfilLulusanMatrixColumn = { id: string; kode: string };

export type CplProfilLulusanMatrixData = {
  rows: CplProfilLulusanMatrixRow[];
  columns: CplProfilLulusanMatrixColumn[];
  mapped: { cplId: string; profilLulusanId: string }[];
};

/**
 * Tabel 2.B.2's editor data (PRD §8.15): active CPL (rows) and active PL (columns), both ordered
 * by Kode, plus every currently-mapped pair. `entries.manage_all` only — this table has no
 * Dosen/`curriculum.edit_own` access at all, unlike 2.B.1/2.B.3.
 */
export async function getCplProfilLulusanMatrixQuery(): Promise<CplProfilLulusanMatrixData> {
  await requireCapability('entries.manage_all');
  const prodiId = await getCurrentProdiId();

  const [rows, columns, mapped] = await Promise.all([
    db
      .select({ id: cplTable.id, kode: cplTable.kode, deskripsi: cplTable.deskripsi })
      .from(cplTable)
      .where(and(eq(cplTable.prodiId, prodiId), isNull(cplTable.archivedAt)))
      .orderBy(asc(cplTable.kode)),
    db
      .select({ id: profilLulusanTable.id, kode: profilLulusanTable.kode })
      .from(profilLulusanTable)
      .where(and(eq(profilLulusanTable.prodiId, prodiId), isNull(profilLulusanTable.archivedAt)))
      .orderBy(asc(profilLulusanTable.kode)),
    db
      .select({ cplId: cplPlTable.cplId, profilLulusanId: cplPlTable.profilLulusanId })
      .from(cplPlTable)
      .innerJoin(cplTable, eq(cplTable.id, cplPlTable.cplId))
      .where(eq(cplTable.prodiId, prodiId)),
  ]);

  return { rows, columns, mapped };
}
