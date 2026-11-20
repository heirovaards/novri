import { and, eq, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import { requireCapability } from '../../../auth/require-capability';
import { db } from '../../../db/client';
import { identitasPengusulTable } from '../../../db/tables/identitas-pengusul.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { getActivePeriodQuery } from '../../period/queries/get-active-period.query';

export type IdentitasPengusulDetail = {
  id: string;
  status: EntryStatus;
  rowVersion: number;
  returnNote: string | null;
  perguruanTinggi: string | null;
  upps: string | null;
  jenisProgram: string | null;
  namaPs: string | null;
  alamat: string | null;
  telepon: string | null;
  email: string | null;
  website: string | null;
  skPtNomor: string | null;
  skPtTanggal: string | null;
  skPtPejabat: string | null;
  skPsNomor: string | null;
  skPsTanggal: string | null;
  skPsPejabat: string | null;
  tahunPertama: number | null;
  peringkatId: string | null;
  peringkatLabel: string | null;
  skAkreditasiNomor: string | null;
};

/**
 * The active period's Identitas Pengusul row, or `null` when the prodi has none yet — which is
 * also the answer when there is no period at all, since a type S row is period-scoped and the
 * screen shows its empty state either way.
 *
 * `peringkatLabel` comes along so a read-only view does not have to resolve the reference option
 * a second time; the form uses `peringkatId`.
 */
export async function getIdentitasPengusulQuery(): Promise<IdentitasPengusulDetail | null> {
  await requireCapability('entries.manage_all');
  const period = await getActivePeriodQuery();
  if (!period) return null;

  const prodiId = await getCurrentProdiId();

  const [row] = await db
    .select({ entry: identitasPengusulTable, peringkatLabel: refOptionTable.label })
    .from(identitasPengusulTable)
    .leftJoin(refOptionTable, eq(refOptionTable.id, identitasPengusulTable.peringkatId))
    .where(
      and(
        eq(identitasPengusulTable.prodiId, prodiId),
        eq(identitasPengusulTable.periodId, period.id),
        isNull(identitasPengusulTable.deletedAt),
      ),
    )
    .limit(1);
  if (!row) return null;

  const entry = row.entry;
  return {
    id: entry.id,
    status: entry.status,
    rowVersion: entry.rowVersion,
    returnNote: entry.returnNote,
    perguruanTinggi: entry.perguruanTinggi,
    upps: entry.upps,
    jenisProgram: entry.jenisProgram,
    namaPs: entry.namaPs,
    alamat: entry.alamat,
    telepon: entry.telepon,
    email: entry.email,
    website: entry.website,
    skPtNomor: entry.skPtNomor,
    skPtTanggal: entry.skPtTanggal,
    skPtPejabat: entry.skPtPejabat,
    skPsNomor: entry.skPsNomor,
    skPsTanggal: entry.skPsTanggal,
    skPsPejabat: entry.skPsPejabat,
    tahunPertama: entry.tahunPertama,
    peringkatId: entry.peringkatId,
    peringkatLabel: row.peringkatLabel,
    skAkreditasiNomor: entry.skAkreditasiNomor,
  };
}
