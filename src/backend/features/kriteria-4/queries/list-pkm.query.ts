import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import { requireCapability } from '../../../auth/require-capability';
import { buildOwnershipFilter } from '../../../lkps/workflow/build-ownership-filter';
import { getEntityConfig } from '../../../lkps/workflow/get-entity-config';
import { db } from '../../../db/client';
import { dosenTable } from '../../../db/tables/dosen.table';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';
import { tridharmaDanaTable } from '../../../db/tables/tridharma-dana.table';
import { tridharmaDosenTable } from '../../../db/tables/tridharma-dosen.table';
import { tridharmaMahasiswaTable } from '../../../db/tables/tridharma-mahasiswa.table';
import { tridharmaTable } from '../../../db/tables/tridharma.table';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { getActivePeriodQuery } from '../../period/queries/get-active-period.query';

export type PkmRow = {
  id: string;
  judul: string;
  ketuaDosenId: string;
  ketuaNama: string;
  jenisHibahId: string | null;
  jenisHibahLabel: string | null;
  sumberLingkup: 'L' | 'N' | 'I' | null;
  durasiTahun: number | null;
  mahasiswaCount: number;
  ts2: number | null;
  ts1: number | null;
  ts: number | null;
  evidenceCount: number;
  status: EntryStatus;
  rowVersion: number;
  returnNote: string | null;
};

/**
 * Every live row of Tabel 4.A.2 PkM DTPR, Hibah dan Pembiayaan PkM, for the work screen's list —
 * the `kind: 'pkm'` twin of `listPenelitianQuery`. `tridharma` is `year_values`-anchored (TRD
 * §11): the parent row carries no period or year column of its own, so this reads every live
 * `kind: 'pkm'` row of the prodi and resolves TS-2/TS-1/TS from the active period's
 * `tridharma_dana` children instead of filtering the parent query by it.
 *
 * Gated on `entries.manage_own` — the lower bar every submitting role holds (Kaprodi, Admin
 * Prodi, DTPR) — then narrowed by `buildOwnershipFilter`: a DTPR sees only rows they are Ketua
 * of, since `tridharma.ownerMode` is `'dosen'`. Order per PRD §8.28: Ketua A–Z, then Judul.
 */
export async function listPkmQuery(): Promise<PkmRow[]> {
  const user = await requireCapability('entries.manage_own');
  const period = await getActivePeriodQuery();
  if (!period) return [];

  const prodiId = await getCurrentProdiId();
  const ownershipFilter = buildOwnershipFilter(user, getEntityConfig('tridharma'));

  const conditions = [eq(tridharmaTable.prodiId, prodiId), eq(tridharmaTable.kind, 'pkm'), isNull(tridharmaTable.deletedAt)];
  if (ownershipFilter) conditions.push(ownershipFilter);

  const records = await db
    .select({
      id: tridharmaTable.id,
      status: tridharmaTable.status,
      rowVersion: tridharmaTable.rowVersion,
      returnNote: tridharmaTable.returnNote,
      judul: tridharmaTable.judul,
      jenisHibahId: tridharmaTable.jenisHibahId,
      jenisHibahLabel: refOptionTable.label,
      sumberLingkup: tridharmaTable.sumberLingkup,
      durasiTahun: tridharmaTable.durasiTahun,
      ketuaDosenId: tridharmaDosenTable.dosenId,
      ketuaNama: dosenTable.nama,
    })
    .from(tridharmaTable)
    .innerJoin(tridharmaDosenTable, and(eq(tridharmaDosenTable.tridharmaId, tridharmaTable.id), eq(tridharmaDosenTable.peran, 'ketua')))
    .innerJoin(dosenTable, eq(dosenTable.id, tridharmaDosenTable.dosenId))
    .leftJoin(refOptionTable, eq(refOptionTable.id, tridharmaTable.jenisHibahId))
    .where(and(...conditions))
    .orderBy(asc(dosenTable.nama), asc(tridharmaTable.judul));

  const ids = records.map((record) => record.id);

  const [danaRows, mahasiswaRows, evidence] =
    ids.length === 0
      ? [[], [], []]
      : await Promise.all([
          db.select({ tridharmaId: tridharmaDanaTable.tridharmaId, academicYearId: tridharmaDanaTable.academicYearId, amountRp: tridharmaDanaTable.amountRp }).from(tridharmaDanaTable).where(inArray(tridharmaDanaTable.tridharmaId, ids)),
          db.select({ tridharmaId: tridharmaMahasiswaTable.tridharmaId }).from(tridharmaMahasiswaTable).where(inArray(tridharmaMahasiswaTable.tridharmaId, ids)),
          db
            .select({ entityId: evidenceLinkTable.entityId })
            .from(evidenceLinkTable)
            .where(and(eq(evidenceLinkTable.entityType, 'tridharma'), inArray(evidenceLinkTable.entityId, ids))),
        ]);

  const amountsByTridharma = new Map<string, Map<string, number>>();
  for (const dana of danaRows) {
    const byYear = amountsByTridharma.get(dana.tridharmaId) ?? new Map<string, number>();
    byYear.set(dana.academicYearId, dana.amountRp);
    amountsByTridharma.set(dana.tridharmaId, byYear);
  }

  const mahasiswaCountByTridharma = new Map<string, number>();
  for (const row of mahasiswaRows) mahasiswaCountByTridharma.set(row.tridharmaId, (mahasiswaCountByTridharma.get(row.tridharmaId) ?? 0) + 1);

  const evidenceCountByTridharma = new Map<string, number>();
  for (const link of evidence) evidenceCountByTridharma.set(link.entityId, (evidenceCountByTridharma.get(link.entityId) ?? 0) + 1);

  return records.map((record) => {
    const byYear = amountsByTridharma.get(record.id);
    return {
      id: record.id,
      judul: record.judul ?? '—',
      ketuaDosenId: record.ketuaDosenId,
      ketuaNama: record.ketuaNama,
      jenisHibahId: record.jenisHibahId,
      jenisHibahLabel: record.jenisHibahLabel,
      sumberLingkup: record.sumberLingkup,
      durasiTahun: record.durasiTahun,
      mahasiswaCount: mahasiswaCountByTridharma.get(record.id) ?? 0,
      ts2: byYear?.get(period.ts2.id) ?? null,
      ts1: byYear?.get(period.ts1.id) ?? null,
      ts: byYear?.get(period.ts.id) ?? null,
      evidenceCount: evidenceCountByTridharma.get(record.id) ?? 0,
      status: record.status,
      rowVersion: record.rowVersion,
      returnNote: record.returnNote,
    };
  });
}
