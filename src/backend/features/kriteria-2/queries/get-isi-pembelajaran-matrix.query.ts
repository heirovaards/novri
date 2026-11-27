import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import { redirect } from 'next/navigation';
import { appRoutes } from '@shared/constants/app-routes';
import { canPerform } from '@shared/permissions/can-perform';
import { requireSessionUser } from '../../../auth/require-session-user';
import { db } from '../../../db/client';
import { mataKuliahTable } from '../../../db/tables/mata-kuliah.table';
import { mkDosenTable } from '../../../db/tables/mk-dosen.table';
import { mkPlTable } from '../../../db/tables/mk-pl.table';
import { profilLulusanTable } from '../../../db/tables/profil-lulusan.table';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';

export type IsiPembelajaranMatrixRow = {
  id: string;
  kode: string;
  nama: string;
  sks: number;
  semester: number;
  /** A Dosen who is not this course's pengampu may not toggle it (PRD §8.14). */
  disabled: boolean;
};

export type IsiPembelajaranMatrixColumn = { id: string; kode: string };

export type IsiPembelajaranMatrixData = {
  rows: IsiPembelajaranMatrixRow[];
  columns: IsiPembelajaranMatrixColumn[];
  /** `mataKuliahId::profilLulusanId` pairs currently mapped. */
  mapped: string[];
};

/**
 * TRD §7.6: feeds `IsiPembelajaranMatrix`/`MatrixGrid` on 2.B.1. Self-contained like
 * `getKurikulumPemetaanQuery` — reachable by either `entries.manage_all` or
 * `curriculum.edit_own`, the union the screen's own `requireCapability('curriculum.edit_own')`
 * already narrows to kaprodi/admin_prodi/dosen, so both capabilities are checked here again
 * rather than trusted from the caller.
 */
export async function getIsiPembelajaranMatrixQuery(): Promise<IsiPembelajaranMatrixData> {
  const user = await requireSessionUser();
  if (!canPerform(user, 'entries.manage_all') && !canPerform(user, 'curriculum.edit_own')) redirect(appRoutes.forbidden);

  const prodiId = await getCurrentProdiId();
  const canEditAll = canPerform(user, 'entries.manage_all');

  const [mataKuliah, profilLulusan] = await Promise.all([
    db
      .select({ id: mataKuliahTable.id, kode: mataKuliahTable.kode, nama: mataKuliahTable.nama, sks: mataKuliahTable.sks, semester: mataKuliahTable.semester })
      .from(mataKuliahTable)
      .where(and(eq(mataKuliahTable.prodiId, prodiId), isNull(mataKuliahTable.archivedAt)))
      .orderBy(asc(mataKuliahTable.semester), asc(mataKuliahTable.kode)),
    db
      .select({ id: profilLulusanTable.id, kode: profilLulusanTable.kode })
      .from(profilLulusanTable)
      .where(and(eq(profilLulusanTable.prodiId, prodiId), isNull(profilLulusanTable.archivedAt)))
      .orderBy(asc(profilLulusanTable.kode)),
  ]);

  const mataKuliahIds = mataKuliah.map((row) => row.id);

  const [mapped, pengampuIds] = await Promise.all([
    mataKuliahIds.length === 0
      ? Promise.resolve([])
      : db
          .select({ mataKuliahId: mkPlTable.mataKuliahId, profilLulusanId: mkPlTable.profilLulusanId })
          .from(mkPlTable)
          .where(inArray(mkPlTable.mataKuliahId, mataKuliahIds)),
    canEditAll || !user.dosenId
      ? Promise.resolve([])
      : db
          .select({ mataKuliahId: mkDosenTable.mataKuliahId })
          .from(mkDosenTable)
          .where(eq(mkDosenTable.dosenId, user.dosenId)),
  ]);

  const taughtIds = new Set(pengampuIds.map((row) => row.mataKuliahId));

  return {
    rows: mataKuliah.map((row) => ({ ...row, disabled: !canEditAll && !taughtIds.has(row.id) })),
    columns: profilLulusan,
    mapped: mapped.map((row) => `${row.mataKuliahId}::${row.profilLulusanId}`),
  };
}
