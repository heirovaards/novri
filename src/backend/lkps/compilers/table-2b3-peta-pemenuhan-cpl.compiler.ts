import { and, eq, inArray, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { BodyRow, Cell, CompileCtx, CompiledTableCore, HeaderCell } from '@shared/types/table-model.type';
import type { db } from '../../db/client';
import { cplTable } from '../../db/tables/cpl.table';
import { cpmkTable } from '../../db/tables/cpmk.table';
import { cpmkMkTable } from '../../db/tables/cpmk-mk.table';
import { kurikulumPemetaanTable } from '../../db/tables/kurikulum-pemetaan.table';
import { mataKuliahTable } from '../../db/tables/mata-kuliah.table';
import { getTableDefinition } from '../registry/get-table-definition';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const MIN_SEMESTER_COLUMNS = 8;

/**
 * Tabel 2.B.3 Peta Pemenuhan CPL (PRD §8.16): rows are active CPMK, grouped under their active
 * CPL via a real HTML `rowSpan` merge (the first CPMK row of a CPL carries the CPL cell with
 * `rowSpan` = that CPL's active-CPMK count; later rows for the same CPL omit the cell entirely —
 * `official-table.component.tsx`'s `bodyRow` just maps `row.cells` in array order, so this is the
 * one place in the renderer that needs cells actually left out, not blanked). A CPL with zero
 * active CPMK contributes no row — there is nothing to merge over.
 *
 * Per the phase file's line 37 ("Preview shows mappings only when the record is submitted or
 * verified; export only when verified", confirmed over the PRD text as the higher-priority
 * source and the workgroup's shared ruling across all three 2.B compilers): row *structure*
 * (every active CPL/CPMK) always renders from master data; only the *mapping content* — the
 * comma-joined course Kode in each semester cell — is blanked to "—" until the one shared
 * `kurikulum_pemetaan` record's status qualifies for `ctx.mode`.
 */
export async function compileTable2b3PetaPemenuhanCpl(tx: typeof db | Tx, ctx: CompileCtx): Promise<CompiledTableCore> {
  const definition = getTableDefinition('2.B.3');

  const [cplRows, mataKuliahRows, existing] = await Promise.all([
    tx
      .select()
      .from(cplTable)
      .where(and(eq(cplTable.prodiId, ctx.prodiId), isNull(cplTable.archivedAt)))
      .orderBy(cplTable.sort),
    tx
      .select({ id: mataKuliahTable.id, kode: mataKuliahTable.kode, semester: mataKuliahTable.semester })
      .from(mataKuliahTable)
      .where(and(eq(mataKuliahTable.prodiId, ctx.prodiId), isNull(mataKuliahTable.archivedAt))),
    tx
      .select()
      .from(kurikulumPemetaanTable)
      .where(and(eq(kurikulumPemetaanTable.periodId, ctx.period.id), isNull(kurikulumPemetaanTable.deletedAt)))
      .limit(1)
      .then(([row]) => row ?? null),
  ]);

  const cpmkRows =
    cplRows.length === 0
      ? []
      : await tx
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
          .orderBy(cpmkTable.sort);

  const cpmkMkRows =
    cpmkRows.length === 0
      ? []
      : await tx
          .select()
          .from(cpmkMkTable)
          .where(
            inArray(
              cpmkMkTable.cpmkId,
              cpmkRows.map((row) => row.id),
            ),
          );

  const mataKuliahById = new Map(mataKuliahRows.map((row) => [row.id, row]));

  const statuses: EntryStatus[] = ctx.mode === 'export' ? ['verified'] : ['submitted', 'verified'];
  const mappingVisible = existing !== null && statuses.includes(existing.status as EntryStatus);

  const kodeByCpmkAndSemester = new Map<string, Map<number, string[]>>();
  for (const row of cpmkMkRows) {
    const mataKuliah = mataKuliahById.get(row.mataKuliahId);
    if (!mataKuliah) continue; // Mapped to an archived course: excluded, same as the editor's query.
    const bySemester = kodeByCpmkAndSemester.get(row.cpmkId) ?? new Map<number, string[]>();
    const list = bySemester.get(mataKuliah.semester) ?? [];
    list.push(mataKuliah.kode);
    bySemester.set(mataKuliah.semester, list);
    kodeByCpmkAndSemester.set(row.cpmkId, bySemester);
  }

  const highestSemester = mataKuliahRows.reduce((max, row) => Math.max(max, row.semester), 0);
  const semesterCount = Math.max(MIN_SEMESTER_COLUMNS, highestSemester);
  const columnCount = 2 + semesterCount;

  const cpmkByCpl = new Map<string, (typeof cpmkRows)[number][]>();
  for (const row of cpmkRows) {
    const list = cpmkByCpl.get(row.cplId) ?? [];
    list.push(row);
    cpmkByCpl.set(row.cplId, list);
  }

  function semesterCell(cpmkId: string, semester: number): Cell {
    if (!mappingVisible) return { v: null, kind: 'text', align: 'left' };
    const codes = kodeByCpmkAndSemester.get(cpmkId)?.get(semester) ?? [];
    return { v: codes.length === 0 ? null : codes.sort((a, b) => a.localeCompare(b)).join(', '), kind: 'text', align: 'left' };
  }

  const entry = existing ? { entityType: 'kurikulum_pemetaan' as const, id: existing.id, status: existing.status as EntryStatus } : undefined;

  const rows: BodyRow[] = [];
  for (const cpl of cplRows) {
    const cpmks = cpmkByCpl.get(cpl.id) ?? [];
    cpmks.forEach((cpmk, index) => {
      const cells: Cell[] = [];
      if (index === 0) cells.push({ v: cpl.kode, kind: 'text', align: 'left', ...(cpmks.length > 1 ? { rowSpan: cpmks.length } : {}) });
      cells.push({ v: cpmk.kode, kind: 'text', align: 'left' });
      for (let semester = 1; semester <= semesterCount; semester += 1) cells.push(semesterCell(cpmk.id, semester));
      rows.push({ variant: 'data', ...(entry ? { entry } : {}), cells });
    });
  }

  const header: HeaderCell[][] = [[{ label: 'CPL' }, { label: 'CPMK' }, ...Array.from({ length: semesterCount }, (_, index) => ({ label: `Semester ${index + 1}` }))]];

  return {
    code: definition.code,
    title: `Tabel ${definition.code} ${definition.title}`,
    header,
    columnCount,
    rows,
    footer: [],
    notes: [],
  };
}
