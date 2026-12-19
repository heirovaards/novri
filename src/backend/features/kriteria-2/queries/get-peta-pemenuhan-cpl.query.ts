import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import { requireCapability } from '../../../auth/require-capability';
import { db } from '../../../db/client';
import { cplTable } from '../../../db/tables/cpl.table';
import { cpmkTable } from '../../../db/tables/cpmk.table';
import { cpmkMkTable } from '../../../db/tables/cpmk-mk.table';
import { mataKuliahTable } from '../../../db/tables/mata-kuliah.table';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';

export type PetaPemenuhanCplMataKuliah = { id: string; kode: string; semester: number };
export type PetaPemenuhanCplCpmk = { id: string; kode: string; deskripsi: string; mataKuliah: PetaPemenuhanCplMataKuliah[] };
export type PetaPemenuhanCplCpl = { id: string; kode: string; deskripsi: string; cpmk: PetaPemenuhanCplCpmk[] };
export type PetaPemenuhanCplMataKuliahOption = { id: string; kode: string; nama: string; semester: number; canEdit: boolean };

export type PetaPemenuhanCplData = {
  cpl: PetaPemenuhanCplCpl[];
  mataKuliahOptions: PetaPemenuhanCplMataKuliahOption[];
  canManageAll: boolean;
};

/**
 * The editor's data for 2.B.3 (PRD §8.16, §5 D-21): active CPL -> active CPMK -> its
 * currently-mapped active Mata Kuliah, plus the full active-Mata-Kuliah option list the
 * multi-pick adds from. Archived CPL/CPMK/Mata Kuliah rows are excluded entirely. Under D-21
 * every role holds `entries.manage_all`, so every option has `canEdit: true`.
 */
export async function getPetaPemenuhanCplQuery(): Promise<PetaPemenuhanCplData> {
  await requireCapability('entries.manage_all');
  const prodiId = await getCurrentProdiId();
  const canManageAll = true;

  const cplRows = await db
    .select()
    .from(cplTable)
    .where(and(eq(cplTable.prodiId, prodiId), isNull(cplTable.archivedAt)))
    .orderBy(asc(cplTable.sort));
  const mataKuliahRows = await db
    .select({ id: mataKuliahTable.id, kode: mataKuliahTable.kode, nama: mataKuliahTable.nama, semester: mataKuliahTable.semester })
    .from(mataKuliahTable)
    .where(and(eq(mataKuliahTable.prodiId, prodiId), isNull(mataKuliahTable.archivedAt)))
    .orderBy(asc(mataKuliahTable.kode));

  const mataKuliahOptions: PetaPemenuhanCplMataKuliahOption[] = mataKuliahRows.map((row) => ({
    ...row,
    canEdit: true,
  }));
  const mataKuliahById = new Map(mataKuliahRows.map((row) => [row.id, row]));

  if (cplRows.length === 0) return { cpl: [], mataKuliahOptions, canManageAll };

  const cpmkRows = await db
    .select()
    .from(cpmkTable)
    .where(
      and(
        inArray(
          cpmkTable.cplId,
          cplRows.map((row) => row.id),
        ),
        isNull(cpmkTable.archivedAt),
      ),
    )
    .orderBy(asc(cpmkTable.sort));

  const cpmkMkRows =
    cpmkRows.length === 0
      ? []
      : await db
          .select()
          .from(cpmkMkTable)
          .where(
            inArray(
              cpmkMkTable.cpmkId,
              cpmkRows.map((row) => row.id),
            ),
          );

  const mataKuliahByCpmk = new Map<string, PetaPemenuhanCplMataKuliah[]>();
  for (const row of cpmkMkRows) {
    const mataKuliah = mataKuliahById.get(row.mataKuliahId);
    if (!mataKuliah) continue; // Mapped to an archived course: excluded from the editor and compiler alike.
    const list = mataKuliahByCpmk.get(row.cpmkId) ?? [];
    list.push({ id: mataKuliah.id, kode: mataKuliah.kode, semester: mataKuliah.semester });
    mataKuliahByCpmk.set(row.cpmkId, list);
  }

  const cpmkByCpl = new Map<string, PetaPemenuhanCplCpmk[]>();
  for (const row of cpmkRows) {
    const list = cpmkByCpl.get(row.cplId) ?? [];
    list.push({ id: row.id, kode: row.kode, deskripsi: row.deskripsi, mataKuliah: (mataKuliahByCpmk.get(row.id) ?? []).sort((a, b) => a.kode.localeCompare(b.kode)) });
    cpmkByCpl.set(row.cplId, list);
  }

  const cpl: PetaPemenuhanCplCpl[] = cplRows.map((row) => ({ id: row.id, kode: row.kode, deskripsi: row.deskripsi, cpmk: cpmkByCpl.get(row.id) ?? [] }));

  return { cpl, mataKuliahOptions, canManageAll };
}
