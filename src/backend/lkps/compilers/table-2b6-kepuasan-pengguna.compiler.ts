import { and, eq, inArray, isNull } from 'drizzle-orm';
import { kemampuanLulusanOptions } from '@shared/constants/kemampuan-lulusan-options';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { BodyRow, Cell, CompileCtx, CompiledTableCore } from '@shared/types/table-model.type';
import type { db } from '../../db/client';
import { kepuasanItemTable } from '../../db/tables/kepuasan-item.table';
import { kepuasanSurveyTable } from '../../db/tables/kepuasan-survey.table';
import { loadVerifiedLulusan } from '../../features/kriteria-2/lib/load-verified-lulusan';
import { loadVerifiedMhsData } from '../../features/kriteria-2/lib/load-verified-mhs-data';
import { getTableDefinition } from '../registry/get-table-definition';
import { sumCells } from './helpers/sum-cells';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const COLUMN_COUNT = 7; // No. · Jenis Kemampuan · 4 persentase · Rencana Tindak Lanjut

type PctKey = 'pctSangatBaik' | 'pctBaik' | 'pctCukup' | 'pctKurang';
const PCT_KEYS: PctKey[] = ['pctSangatBaik', 'pctBaik', 'pctCukup', 'pctKurang'];

/**
 * Tabel 2.B.6 Kepuasan Pengguna Lulusan (PRD §8.18): No · Jenis Kemampuan · Tingkat Kepuasan
 * Pengguna (%)[Sangat Baik, Baik, Cukup, Kurang] · Rencana Tindak Lanjut oleh UPPS/PS, rows fixed
 * to `kemampuanLulusanOptions`'s seven labels in order.
 *
 * Structure always renders all seven rows (the same rule `table-2a1-data-mahasiswa.compiler.ts`
 * applies to a missing year, generalised here to a missing survey or a missing item): content
 * blanks to `{ v: null }` when no qualifying (`submitted`/`verified` per `ctx.mode`) survey exists
 * for TS, or an item was never written for that row. All seven rows carry the same `entry` pointer
 * when the survey exists — `compileTable`'s stats/issues come from `runTableRules`, not from row
 * count, so one entry across seven rows is never double-counted.
 *
 * Three of the four footers read *other* tables and are independent of this entity's own status:
 * "Jumlah alumni/lulusan dalam 3 tahun terakhir" (`loadVerifiedLulusan`, TS-2..TS) and "Jumlah
 * mahasiswa aktif pada tahun TS" (`loadVerifiedMhsData`, TS) report whatever those tables have
 * verified regardless of whether a Kepuasan survey exists at all — the same way 2.D's "Jumlah
 * Lulusan" footer never depends on 2.D having any rows. Only "Jumlah" (this table's own percentage
 * sums) and "Jumlah pengguna lulusan sebagai responden" (this table's own field) are gated on the
 * survey being **verified**.
 */
export async function compileTable2b6KepuasanPengguna(tx: typeof db | Tx, ctx: CompileCtx): Promise<CompiledTableCore> {
  const definition = getTableDefinition('2.B.6');
  const statuses: EntryStatus[] = ctx.mode === 'export' ? ['verified'] : ['verified', 'submitted'];

  const [survey] = await tx
    .select()
    .from(kepuasanSurveyTable)
    .where(
      and(
        eq(kepuasanSurveyTable.prodiId, ctx.prodiId),
        eq(kepuasanSurveyTable.academicYearId, ctx.period.ts.id),
        isNull(kepuasanSurveyTable.deletedAt),
        inArray(kepuasanSurveyTable.status, statuses),
      ),
    )
    .limit(1);

  const items = survey ? await tx.select().from(kepuasanItemTable).where(eq(kepuasanItemTable.surveyId, survey.id)) : [];
  const byKemampuan = new Map(items.map((item) => [item.kemampuan, item]));

  const pctCell = (value: string | null | undefined): Cell => ({ v: value === null || value === undefined ? null : Number(value), kind: 'percent', align: 'right' });

  const rows: BodyRow[] = kemampuanLulusanOptions.map((kemampuan, index) => {
    const item = byKemampuan.get(kemampuan);
    const cells: Cell[] = [
      { v: index + 1, kind: 'int', align: 'center' },
      { v: kemampuan, kind: 'text', align: 'left' },
      ...PCT_KEYS.map((key) => pctCell(item?.[key])),
      { v: item?.rencanaTindakLanjut ?? null, kind: 'text', align: 'left' },
    ];
    return survey ? { variant: 'data', entry: { entityType: 'kepuasan_survey', id: survey.id, status: survey.status as EntryStatus }, cells } : { variant: 'data', cells };
  });

  const verifiedItems = survey?.status === 'verified' ? items : [];
  const pctColumnValues = (key: PctKey): (number | null)[] => verifiedItems.map((item) => (item[key] === null ? null : Number(item[key])));

  const [lulusanByYear, mhsByYear] = await Promise.all([
    loadVerifiedLulusan(tx, ctx.prodiId, [ctx.period.ts2.id, ctx.period.ts1.id, ctx.period.ts.id]),
    loadVerifiedMhsData(tx, ctx.prodiId, [ctx.period.ts.id]),
  ]);
  const jumlahAlumni = [ctx.period.ts2.id, ctx.period.ts1.id, ctx.period.ts.id].map((yearId) => lulusanByYear[yearId]?.jumlahLulusan ?? null);
  const jumlahResponden = survey?.status === 'verified' ? survey.jumlahResponden : null;
  const jumlahMahasiswaAktif = mhsByYear[ctx.period.ts.id]?.totalAktif ?? null;

  return {
    code: definition.code,
    title: `Tabel ${definition.code} ${definition.title}`,
    header: [
      [
        { label: 'No.', rowSpan: 2 },
        { label: 'Jenis Kemampuan', rowSpan: 2 },
        { label: 'Tingkat Kepuasan Pengguna (%)', colSpan: 4 },
        { label: 'Rencana Tindak Lanjut oleh UPPS/PS', rowSpan: 2 },
      ],
      [{ label: 'Sangat Baik' }, { label: 'Baik' }, { label: 'Cukup' }, { label: 'Kurang' }],
    ],
    columnCount: COLUMN_COUNT,
    rows,
    footer: [
      { label: 'Jumlah', labelColSpan: 2, cells: [...PCT_KEYS.map((key) => sumCells(pctColumnValues(key), 'percent')), { v: null, kind: 'text', align: 'left' }] },
      { label: 'Jumlah alumni/lulusan dalam 3 tahun terakhir', labelColSpan: COLUMN_COUNT - 1, cells: [sumCells(jumlahAlumni)] },
      { label: 'Jumlah pengguna lulusan sebagai responden', labelColSpan: COLUMN_COUNT - 1, cells: [sumCells([jumlahResponden])] },
      { label: 'Jumlah mahasiswa aktif pada tahun TS', labelColSpan: COLUMN_COUNT - 1, cells: [sumCells([jumlahMahasiswaAktif])] },
    ],
    notes: [],
  };
}
