import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { BodyRow, Cell, CompileCtx, CompiledTableCore } from '@shared/types/table-model.type';
import type { db } from '../../db/client';
import { dosenTable } from '../../db/tables/dosen.table';
import { dosenYearTable } from '../../db/tables/dosen-year.table';
import { pengembanganDtprTable } from '../../db/tables/pengembangan-dtpr.table';
import { refOptionTable } from '../../db/tables/ref-option.table';
import { getTableDefinition } from '../registry/get-table-definition';
import { buildEvidenceCell } from './helpers/build-evidence-cell';
import { loadEntryEvidenceMap } from './helpers/load-entry-evidence-map';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const COLUMN_COUNT = 6; // Jenis Pengembangan DTPR · Nama DTPR · TS-2 · TS-1 · TS · Link Bukti

const NOTES = ['Keterangan: Pengisian data tidak berulang, jika dosen dikirim tugas belajar di tahun TS-3, maka tidak lagi dihitung di TS-2.'];

/** Worse (less verified) wins, so a group mixing a submitted and a verified row prints as unverified. */
const STATUS_RANK: Record<EntryStatus, number> = { draft: 0, returned: 0, submitted: 1, verified: 2 };

/**
 * Tabel 3.A.3 Pengembangan DTPR di Bidang Penelitian (PRD §8.23). Self-contained — no twin table
 * to share a helper with (unlike 3.A.2/4.A.2, 3.C.1/4.C.1 and 3.C.3/4.C.3).
 *
 * The PRD's "Official layout" paragraph is the same template `compileTable2cFleksibilitasPembelajaran`
 * already builds (header "Tahun Akademik · TS-2 · TS-1 · TS · Link Bukti", a derived "Jumlah ..."
 * row, a subheader row, then one row per group) — but `pengembangan_dtpr`'s anchor is `'year'`,
 * not `'year_values'` like `fleksibilitas`'s: a (Jenis, DTPR) pair prints as **one** row here but
 * can be backed by up to three separate DB rows, one per TS-2/TS-1/TS year, each with its own
 * evidence slot. So the grouping — and the extra "Jenis Pengembangan DTPR"/"Nama DTPR" leading
 * columns the subheader names — happens here in JS rather than being read off one entity's own
 * `year_values` column. `columnCount` is 6, not `fleksibilitas`'s 5, for the same reason: two
 * identifying columns instead of one, so the top header's "Tahun Akademik" cell spans both.
 *
 * Each printed row's `entry` (cosmetic only — `compile-table.ts`'s `stats`/`issues` come from
 * `runTableRules` independently of what a compiler returns) is the group's first underlying row,
 * with its status widened to the least-verified member of the group, so a pair with one verified
 * year and one merely-submitted year still prints as unverified in preview.
 */
export async function compileTable3a3PengembanganDtpr(tx: typeof db | Tx, ctx: CompileCtx): Promise<CompiledTableCore> {
  const definition = getTableDefinition('3.A.3');
  const statuses: EntryStatus[] = ctx.mode === 'export' ? ['verified'] : ['verified', 'submitted'];
  const years = [ctx.period.ts2, ctx.period.ts1, ctx.period.ts];
  const yearIds = years.map((year) => year.id);

  const records = await tx
    .select({
      id: pengembanganDtprTable.id,
      status: pengembanganDtprTable.status,
      dosenId: pengembanganDtprTable.dosenId,
      dosenNama: dosenTable.nama,
      jenisId: pengembanganDtprTable.jenisId,
      jenisLabel: refOptionTable.label,
      jenisSort: refOptionTable.sort,
      academicYearId: pengembanganDtprTable.academicYearId,
    })
    .from(pengembanganDtprTable)
    .innerJoin(dosenTable, eq(dosenTable.id, pengembanganDtprTable.dosenId))
    .leftJoin(refOptionTable, eq(refOptionTable.id, pengembanganDtprTable.jenisId))
    .where(
      and(
        eq(pengembanganDtprTable.prodiId, ctx.prodiId),
        inArray(pengembanganDtprTable.academicYearId, yearIds),
        isNull(pengembanganDtprTable.deletedAt),
        inArray(pengembanganDtprTable.status, statuses),
      ),
    );

  const evidenceMap = await loadEntryEvidenceMap(
    tx,
    'pengembangan_dtpr',
    records.map((record) => record.id),
  );

  type Group = { jenisId: string; jenisLabel: string; jenisSort: number; dosenId: string; dosenNama: string; byYear: Map<string, (typeof records)[number][]> };
  const groups = new Map<string, Group>();

  for (const record of records) {
    if (!record.jenisId) continue; // Draft rows with no Jenis chosen yet never reach `verified`/`submitted`, but skip defensively.
    const key = `${record.jenisId}:${record.dosenId}`;
    const group = groups.get(key) ?? { jenisId: record.jenisId, jenisLabel: record.jenisLabel ?? '—', jenisSort: record.jenisSort ?? 0, dosenId: record.dosenId, dosenNama: record.dosenNama, byYear: new Map() };
    const bucket = group.byYear.get(record.academicYearId) ?? [];
    bucket.push(record);
    group.byYear.set(record.academicYearId, bucket);
    groups.set(key, group);
  }

  const sortedGroups = [...groups.values()].sort((a, b) => a.jenisSort - b.jenisSort || a.dosenNama.localeCompare(b.dosenNama));

  const intCell = (value: number): Cell => ({ v: value === 0 ? null : value, kind: 'int', align: 'right' });

  const dataRows: BodyRow[] = sortedGroups.map((group) => {
    const entitiesInGroup = years.flatMap((year) => group.byYear.get(year.id) ?? []);
    const files = entitiesInGroup.flatMap((entity) => evidenceMap.get(entity.id)?.bukti ?? []);
    const worst = entitiesInGroup.reduce<(typeof entitiesInGroup)[number] | null>((acc, entity) => (acc && STATUS_RANK[acc.status] <= STATUS_RANK[entity.status] ? acc : entity), null);

    return {
      variant: 'data',
      ...(worst ? { entry: { entityType: 'pengembangan_dtpr' as const, id: worst.id, status: worst.status } } : {}),
      cells: [
        { v: group.jenisLabel, kind: 'text', align: 'left' },
        { v: group.dosenNama, kind: 'text', align: 'left' },
        ...years.map((year) => intCell((group.byYear.get(year.id) ?? []).length)),
        buildEvidenceCell(files),
      ],
    };
  });

  const dtprCounts = await Promise.all(
    years.map((year) =>
      tx
        .select({ dosenId: dosenYearTable.dosenId })
        .from(dosenYearTable)
        .innerJoin(dosenTable, eq(dosenTable.id, dosenYearTable.dosenId))
        .where(and(eq(dosenTable.prodiId, ctx.prodiId), isNull(dosenTable.archivedAt), eq(dosenYearTable.academicYearId, year.id), eq(dosenYearTable.isDtpr, true))),
    ),
  );

  const derivedRow: BodyRow = {
    variant: 'derived',
    cells: [{ v: 'Jumlah Dosen DTPR', kind: 'text', align: 'left', colSpan: 2 }, ...dtprCounts.map((rows) => intCell(rows.length)), { v: null, kind: 'text', align: 'left' }],
  };

  const subheaderRow: BodyRow = {
    variant: 'subheader',
    cells: [
      { v: 'Jenis Pengembangan DTPR', kind: 'text', align: 'left' },
      { v: 'Nama DTPR', kind: 'text', align: 'left' },
      { v: 'Jumlah', kind: 'text', align: 'center', colSpan: 3 },
      { v: null, kind: 'text', align: 'left' },
    ],
  };

  return {
    code: definition.code,
    title: `Tabel ${definition.code} ${definition.title}`,
    header: [[{ label: 'Tahun Akademik', colSpan: 2 }, ...years.map((year) => ({ label: year.label })), { label: 'Link Bukti' }]],
    columnCount: COLUMN_COUNT,
    rows: [derivedRow, subheaderRow, ...dataRows],
    footer: [],
    notes: NOTES,
  };
}
