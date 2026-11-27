import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import { canPerform } from '@shared/permissions/can-perform';
import { requireCapability } from '../../../auth/require-capability';
import { db } from '../../../db/client';
import { cplTable } from '../../../db/tables/cpl.table';
import { cpmkTable } from '../../../db/tables/cpmk.table';
import { cpmkMkTable } from '../../../db/tables/cpmk-mk.table';
import { mataKuliahTable } from '../../../db/tables/mata-kuliah.table';
import { mkDosenTable } from '../../../db/tables/mk-dosen.table';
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
 * The editor's data for 2.B.3 (PRD §8.16): active CPL -> active CPMK -> its currently-mapped
 * active Mata Kuliah, plus the full active-Mata-Kuliah option list the multi-pick adds from.
 * Archived CPL/CPMK/Mata Kuliah rows are excluded entirely (PRD: archived master rows are
 * excluded from matrices and compilers) rather than shown with an `active` flag, unlike the
 * master CPL/CPMK admin query this otherwise resembles — that screen manages archival, this one
 * only maps already-active rows.
 *
 * `canEdit` on each option is per-caller: always true for `entries.manage_all`, otherwise only
 * for the courses the caller's own `dosenId` teaches (`mk_dosen`) — the same ownership
 * `assertMataKuliahPengampu` enforces server-side; this is the read-side mirror that lets the
 * editor grey out and tooltip a Dosen's non-own options instead of letting them try and fail.
 */
export async function getPetaPemenuhanCplQuery(): Promise<PetaPemenuhanCplData> {
  const user = await requireCapability('curriculum.edit_own');
  const prodiId = await getCurrentProdiId();
  const canManageAll = canPerform(user, 'entries.manage_all');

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

  const ownMataKuliahIds = new Set<string>();
  if (!canManageAll && user.dosenId) {
    const ownRows = await db.select({ mataKuliahId: mkDosenTable.mataKuliahId }).from(mkDosenTable).where(eq(mkDosenTable.dosenId, user.dosenId));
    for (const row of ownRows) ownMataKuliahIds.add(row.mataKuliahId);
  }

  const mataKuliahOptions: PetaPemenuhanCplMataKuliahOption[] = mataKuliahRows.map((row) => ({
    ...row,
    canEdit: canManageAll || ownMataKuliahIds.has(row.id),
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
