import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import { requireCapability } from '../../../auth/require-capability';
import { db } from '../../../db/client';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';
import { rekognisiTable } from '../../../db/tables/rekognisi.table';
import { rekognisiTahunTable } from '../../../db/tables/rekognisi-tahun.table';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { getActivePeriodQuery } from '../../period/queries/get-active-period.query';

export type RekognisiLulusanRow = {
  id: string;
  sumberId: string | null;
  sumberCustom: string | null;
  sumberLabel: string;
  jenisPengakuan: string | null;
  ts2: number | null;
  ts1: number | null;
  ts: number | null;
  evidenceCount: number;
  status: EntryStatus;
  rowVersion: number;
  returnNote: string | null;
};

/**
 * Every live row of Tabel 2.D Rekognisi dan Apresiasi Kompetensi Lulusan, for the work screen's
 * list.
 *
 * `rekognisi` is `year_values`-anchored (TRD §11): the parent row carries no period or year
 * column of its own, so this reads every live row of the prodi and resolves TS-2/TS-1/TS from the
 * active period's `rekognisi_tahun` children instead of filtering the parent query by it. Order
 * matches PRD §8.20: reference-list entries first (`ref_option.sort`), then "Lainnya" labels
 * alphabetically — same split `listSumberDanaQuery` uses — and, unlike `dana`, a second tiebreaker
 * within an equal Sumber group: Jenis Pengakuan A–Z, since §8.20 keys rows on both columns and
 * Sumber + Jenis Pengakuan may repeat (no `unique-keys.ts` entry, unlike `fleksibilitas`/`mhs_asal`).
 */
export async function listRekognisiLulusanQuery(): Promise<RekognisiLulusanRow[]> {
  await requireCapability('entries.manage_all');
  const period = await getActivePeriodQuery();
  if (!period) return [];

  const prodiId = await getCurrentProdiId();

  const records = await db
    .select({
      id: rekognisiTable.id,
      status: rekognisiTable.status,
      rowVersion: rekognisiTable.rowVersion,
      sumberId: rekognisiTable.sumberId,
      sumberCustom: rekognisiTable.sumberCustom,
      jenisPengakuan: rekognisiTable.jenisPengakuan,
      returnNote: rekognisiTable.returnNote,
      refLabel: refOptionTable.label,
      refSort: refOptionTable.sort,
    })
    .from(rekognisiTable)
    .leftJoin(refOptionTable, eq(refOptionTable.id, rekognisiTable.sumberId))
    .where(and(eq(rekognisiTable.prodiId, prodiId), isNull(rekognisiTable.deletedAt)))
    .orderBy(asc(refOptionTable.sort), asc(rekognisiTable.sumberCustom));

  const ids = records.map((record) => record.id);

  const [years, evidence] =
    ids.length === 0
      ? [[], []]
      : await Promise.all([
          db.select({ rekognisiId: rekognisiTahunTable.rekognisiId, academicYearId: rekognisiTahunTable.academicYearId, jumlah: rekognisiTahunTable.jumlah }).from(rekognisiTahunTable).where(inArray(rekognisiTahunTable.rekognisiId, ids)),
          db.select({ entityId: evidenceLinkTable.entityId }).from(evidenceLinkTable).where(and(eq(evidenceLinkTable.entityType, 'rekognisi'), inArray(evidenceLinkTable.entityId, ids))),
        ]);

  const amountsByEntry = new Map<string, Map<string, number>>();
  for (const year of years) {
    const byYear = amountsByEntry.get(year.rekognisiId) ?? new Map<string, number>();
    byYear.set(year.academicYearId, year.jumlah);
    amountsByEntry.set(year.rekognisiId, byYear);
  }

  const evidenceCountByEntry = new Map<string, number>();
  for (const link of evidence) evidenceCountByEntry.set(link.entityId, (evidenceCountByEntry.get(link.entityId) ?? 0) + 1);

  // Reference rows are already ordered by `ref_option.sort` from the query (0 keeps that stable
  // order between two *different* reference options); within the same Sumber — the one way these
  // rows can repeat a key, since PRD §8.20 asks for no uniqueness — Jenis Pengakuan breaks the tie.
  const sorted = [...records].sort((a, b) => {
    if (a.sumberId && b.sumberId) return a.sumberId === b.sumberId ? (a.jenisPengakuan ?? '').localeCompare(b.jenisPengakuan ?? '') : 0;
    if (a.sumberId && !b.sumberId) return -1;
    if (!a.sumberId && b.sumberId) return 1;
    const customOrder = (a.sumberCustom ?? '').localeCompare(b.sumberCustom ?? '');
    if (customOrder !== 0) return customOrder;
    return (a.jenisPengakuan ?? '').localeCompare(b.jenisPengakuan ?? '');
  });

  return sorted.map((record) => {
    const byYear = amountsByEntry.get(record.id);
    return {
      id: record.id,
      sumberId: record.sumberId,
      sumberCustom: record.sumberCustom,
      sumberLabel: record.refLabel ?? record.sumberCustom ?? '—',
      jenisPengakuan: record.jenisPengakuan,
      ts2: byYear?.get(period.ts2.id) ?? null,
      ts1: byYear?.get(period.ts1.id) ?? null,
      ts: byYear?.get(period.ts.id) ?? null,
      evidenceCount: evidenceCountByEntry.get(record.id) ?? 0,
      status: record.status,
      rowVersion: record.rowVersion,
      returnNote: record.returnNote,
    };
  });
}
