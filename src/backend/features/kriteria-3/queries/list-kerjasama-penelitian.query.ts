import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import { requireCapability } from '../../../auth/require-capability';
import { db } from '../../../db/client';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { kerjasamaDanaTable } from '../../../db/tables/kerjasama-dana.table';
import { kerjasamaTable } from '../../../db/tables/kerjasama.table';
import { mitraTable } from '../../../db/tables/mitra.table';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { getActivePeriodQuery } from '../../period/queries/get-active-period.query';

export type KerjasamaPenelitianRow = {
  id: string;
  judul: string;
  mitraNama: string;
  ownerDosenId: string | null;
  sumberLingkup: 'L' | 'N' | 'I' | null;
  durasiTahun: number | null;
  /** Sum of TS-2/TS-1/TS, Rp (DESIGN §8's "Dana →" list column). */
  danaTotal: number;
  evidenceCount: number;
  status: EntryStatus;
  rowVersion: number;
  returnNote: string | null;
};

/**
 * Every live row of Tabel 3.C.1 Kerjasama Penelitian, for the work screen's list. Order per
 * PRD §8.24: Judul A–Z.
 */
export async function listKerjasamaPenelitianQuery(): Promise<KerjasamaPenelitianRow[]> {
  await requireCapability('entries.manage_all');
  const period = await getActivePeriodQuery();
  if (!period) return [];

  const prodiId = await getCurrentProdiId();

  const records = await db
    .select({
      id: kerjasamaTable.id,
      status: kerjasamaTable.status,
      rowVersion: kerjasamaTable.rowVersion,
      returnNote: kerjasamaTable.returnNote,
      judul: kerjasamaTable.judul,
      mitraNama: mitraTable.nama,
      ownerDosenId: kerjasamaTable.ownerDosenId,
      sumberLingkup: kerjasamaTable.sumberLingkup,
      durasiTahun: kerjasamaTable.durasiTahun,
    })
    .from(kerjasamaTable)
    .leftJoin(mitraTable, eq(mitraTable.id, kerjasamaTable.mitraId))
    .where(and(eq(kerjasamaTable.prodiId, prodiId), eq(kerjasamaTable.kind, 'penelitian'), isNull(kerjasamaTable.deletedAt)))
    .orderBy(asc(kerjasamaTable.judul));

  const ids = records.map((record) => record.id);

  const [danaRows, evidence] =
    ids.length === 0
      ? [[], []]
      : await Promise.all([
          db.select({ kerjasamaId: kerjasamaDanaTable.kerjasamaId, amountRp: kerjasamaDanaTable.amountRp }).from(kerjasamaDanaTable).where(inArray(kerjasamaDanaTable.kerjasamaId, ids)),
          db
            .select({ entityId: evidenceLinkTable.entityId })
            .from(evidenceLinkTable)
            .where(and(eq(evidenceLinkTable.entityType, 'kerjasama'), inArray(evidenceLinkTable.entityId, ids))),
        ]);

  const danaTotalByKerjasama = new Map<string, number>();
  for (const dana of danaRows) danaTotalByKerjasama.set(dana.kerjasamaId, (danaTotalByKerjasama.get(dana.kerjasamaId) ?? 0) + dana.amountRp);

  const evidenceCountByKerjasama = new Map<string, number>();
  for (const link of evidence) evidenceCountByKerjasama.set(link.entityId, (evidenceCountByKerjasama.get(link.entityId) ?? 0) + 1);

  return records.map((record) => ({
    id: record.id,
    judul: record.judul ?? '—',
    mitraNama: record.mitraNama ?? '—',
    ownerDosenId: record.ownerDosenId,
    sumberLingkup: record.sumberLingkup,
    durasiTahun: record.durasiTahun,
    danaTotal: danaTotalByKerjasama.get(record.id) ?? 0,
    evidenceCount: evidenceCountByKerjasama.get(record.id) ?? 0,
    status: record.status,
    rowVersion: record.rowVersion,
    returnNote: record.returnNote,
  }));
}
