import { and, eq, isNull } from 'drizzle-orm';
import { kemampuanLulusanOptions } from '@shared/constants/kemampuan-lulusan-options';
import type { EntryStatus } from '@shared/types/entry-status.type';
import { requireCapability } from '../../../auth/require-capability';
import { db } from '../../../db/client';
import { kepuasanItemTable } from '../../../db/tables/kepuasan-item.table';
import { kepuasanSurveyTable } from '../../../db/tables/kepuasan-survey.table';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { getActivePeriodQuery } from '../../period/queries/get-active-period.query';

export type KepuasanPenggunaItemDetail = {
  kemampuan: (typeof kemampuanLulusanOptions)[number];
  pctSangatBaik: number | null;
  pctBaik: number | null;
  pctCukup: number | null;
  pctKurang: number | null;
  rencanaTindakLanjut: string | null;
};

export type KepuasanPenggunaDetail = {
  id: string;
  status: EntryStatus;
  rowVersion: number;
  returnNote: string | null;
  jumlahResponden: number | null;
  items: KepuasanPenggunaItemDetail[];
};

/**
 * Tabel 2.B.6's row for TS, or `null` when the prodi has none yet — which is also the answer when
 * there is no active period at all, the same "type S, empty state either way" rule
 * `getIdentitasPengusulQuery` uses.
 *
 * `items` always carries exactly `kemampuanLulusanOptions.length` entries, in that fixed order,
 * regardless of what is actually stored: a `kemampuan` the save action never wrote (should not
 * happen once a row exists, since `saveKepuasanPenggunaAction` always writes all seven together)
 * still maps to an all-null row rather than a shorter array, so the form never has to special-case
 * a missing index.
 */
export async function getKepuasanPenggunaQuery(): Promise<KepuasanPenggunaDetail | null> {
  await requireCapability('entries.manage_all');
  const period = await getActivePeriodQuery();
  if (!period) return null;

  const prodiId = await getCurrentProdiId();

  const [survey] = await db
    .select()
    .from(kepuasanSurveyTable)
    .where(and(eq(kepuasanSurveyTable.prodiId, prodiId), eq(kepuasanSurveyTable.academicYearId, period.ts.id), isNull(kepuasanSurveyTable.deletedAt)))
    .limit(1);
  if (!survey) return null;

  const rows = await db.select().from(kepuasanItemTable).where(eq(kepuasanItemTable.surveyId, survey.id));
  const byKemampuan = new Map(rows.map((row) => [row.kemampuan, row]));

  const items: KepuasanPenggunaItemDetail[] = kemampuanLulusanOptions.map((kemampuan) => {
    const row = byKemampuan.get(kemampuan);
    return {
      kemampuan,
      pctSangatBaik: row?.pctSangatBaik === undefined || row.pctSangatBaik === null ? null : Number(row.pctSangatBaik),
      pctBaik: row?.pctBaik === undefined || row.pctBaik === null ? null : Number(row.pctBaik),
      pctCukup: row?.pctCukup === undefined || row.pctCukup === null ? null : Number(row.pctCukup),
      pctKurang: row?.pctKurang === undefined || row.pctKurang === null ? null : Number(row.pctKurang),
      rencanaTindakLanjut: row?.rencanaTindakLanjut ?? null,
    };
  });

  return {
    id: survey.id,
    status: survey.status,
    rowVersion: survey.rowVersion,
    returnNote: survey.returnNote,
    jumlahResponden: survey.jumlahResponden,
    items,
  };
}
