import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { BodyRow, Cell, CompileCtx, CompiledTableCore, HeaderCell } from '@shared/types/table-model.type';
import type { db } from '../../db/client';
import { kurikulumPemetaanTable } from '../../db/tables/kurikulum-pemetaan.table';
import { mataKuliahTable } from '../../db/tables/mata-kuliah.table';
import { mkPlTable } from '../../db/tables/mk-pl.table';
import { profilLulusanTable } from '../../db/tables/profil-lulusan.table';
import { getTableDefinition } from '../registry/get-table-definition';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Tabel 2.B.1 Isi Pembelajaran (PRD §8.14): No · Mata Kuliah · SKS · Semester · Profil Lulusan
 * (PL)[PL 1, PL 2, …, PL n], rows ordered Semester then Kode, mapped cells "√". "Mata Kuliah"
 * is the course's `nama` only — the instrument lists no separate "Kode" column here, the same
 * "one name column, no code column" shape `table-1a4-ewmp.compiler.ts` uses for "Nama DTPR".
 *
 * All three of 2.B.1–2.B.3 share one `kurikulum_pemetaan` record and status (PRD §7.2 rule 6):
 * `compileTable`'s own `status`/`stats`/`issues` wrapper already reads that through the generic
 * entity-registry engine, since `kurikulum_pemetaan.tableCodes()` names all three codes. What
 * that wrapper does not decide is whether a mapped cell actually shows "√" — the phase file's own
 * rule ("preview shows mappings only when the record is submitted or verified; export only when
 * verified") is this compiler's own concern, so it reads the record's status directly and, when
 * it does not qualify for `ctx.mode`, renders every PL cell as unmapped. Rows and the No/Mata
 * Kuliah/SKS/Semester columns always render regardless — only the mapping content is gated.
 *
 * Every row carries the **same** `entry` (the one shared record, when it exists) rather than
 * none: DESIGN §7.6's unverified-row treatment (italic, dashed border, one "Diajukan"-style badge)
 * is table-wide, not per-row, here — `official-table.component.tsx` already renders the badge
 * once per contiguous run of the same `entry.id`, so giving every row the identical id produces
 * exactly one badge for the whole table for free, with no renderer change.
 */
export async function compileTable2b1IsiPembelajaran(tx: typeof db | Tx, ctx: CompileCtx): Promise<CompiledTableCore> {
  const definition = getTableDefinition('2.B.1');

  const [mataKuliah, profilLulusan, kurikulum] = await Promise.all([
    tx
      .select({ id: mataKuliahTable.id, nama: mataKuliahTable.nama, sks: mataKuliahTable.sks, semester: mataKuliahTable.semester })
      .from(mataKuliahTable)
      .where(and(eq(mataKuliahTable.prodiId, ctx.prodiId), isNull(mataKuliahTable.archivedAt)))
      .orderBy(asc(mataKuliahTable.semester), asc(mataKuliahTable.kode)),
    tx
      .select({ id: profilLulusanTable.id, kode: profilLulusanTable.kode })
      .from(profilLulusanTable)
      .where(and(eq(profilLulusanTable.prodiId, ctx.prodiId), isNull(profilLulusanTable.archivedAt)))
      .orderBy(asc(profilLulusanTable.kode)),
    tx
      .select({ id: kurikulumPemetaanTable.id, status: kurikulumPemetaanTable.status })
      .from(kurikulumPemetaanTable)
      .where(and(eq(kurikulumPemetaanTable.periodId, ctx.period.id), isNull(kurikulumPemetaanTable.deletedAt)))
      .limit(1)
      .then(([row]) => row ?? null),
  ]);

  const qualifying: EntryStatus[] = ctx.mode === 'export' ? ['verified'] : ['verified', 'submitted'];
  const showMappings = kurikulum !== null && qualifying.includes(kurikulum.status as EntryStatus);

  const mataKuliahIds = mataKuliah.map((row) => row.id);
  const mkPlRows =
    showMappings && mataKuliahIds.length > 0
      ? await tx
          .select({ mataKuliahId: mkPlTable.mataKuliahId, profilLulusanId: mkPlTable.profilLulusanId })
          .from(mkPlTable)
          .where(inArray(mkPlTable.mataKuliahId, mataKuliahIds))
      : [];
  const mapped = new Set(mkPlRows.map((row) => `${row.mataKuliahId}::${row.profilLulusanId}`));

  const columnCount = 4 + profilLulusan.length;

  const header: HeaderCell[][] =
    profilLulusan.length === 0
      ? [[{ label: 'No.' }, { label: 'Mata Kuliah' }, { label: 'SKS' }, { label: 'Semester' }]]
      : [
          [{ label: 'No.', rowSpan: 2 }, { label: 'Mata Kuliah', rowSpan: 2 }, { label: 'SKS', rowSpan: 2 }, { label: 'Semester', rowSpan: 2 }, { label: 'Profil Lulusan (PL)', colSpan: profilLulusan.length }],
          profilLulusan.map((pl) => ({ label: pl.kode })),
        ];

  const rows: BodyRow[] = mataKuliah.map((row, index) => {
    const checkCells: Cell[] = profilLulusan.map((pl) => ({ v: mapped.has(`${row.id}::${pl.id}`) ? '√' : null, kind: 'check', align: 'center' }));
    return {
      variant: 'data',
      ...(kurikulum ? { entry: { entityType: 'kurikulum_pemetaan' as const, id: kurikulum.id, status: kurikulum.status as EntryStatus } } : {}),
      cells: [{ v: index + 1, kind: 'int', align: 'center' }, { v: row.nama, kind: 'text', align: 'left' }, { v: row.sks, kind: 'int', align: 'right' }, { v: row.semester, kind: 'int', align: 'right' }, ...checkCells],
    };
  });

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
