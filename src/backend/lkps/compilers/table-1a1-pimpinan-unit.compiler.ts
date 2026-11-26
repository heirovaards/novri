import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { BodyRow, CompileCtx, CompiledTableCore } from '@shared/types/table-model.type';
import type { db } from '../../db/client';
import { pimpinanUnitTable } from '../../db/tables/pimpinan-unit.table';
import { getTableDefinition } from '../registry/get-table-definition';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const COLUMN_COUNT = 6;

/**
 * Tabel 1.A.1 Pimpinan dan Tupoksi UPPS dan PS (PRD §8.5): Unit Kerja · Nama Ketua · Periode
 * Jabatan · Pendidikan Terakhir · Jabatan Fungsional · Tugas Pokok dan Fungsi, no "No." column and
 * no footer.
 *
 * Rows always read the entry's own stored columns, never the linked Dosen's live master data
 * (`pimpinanUnitSchema`'s doc comment and `getDosenPrefillAction` only ever pre-fill the form; the
 * compiler has no reason to join `dosen`).
 *
 * Order: creation order (PRD §8.5 gives no other).
 */
export async function compileTable1a1PimpinanUnit(tx: typeof db | Tx, ctx: CompileCtx): Promise<CompiledTableCore> {
  const definition = getTableDefinition('1.A.1');
  const statuses: EntryStatus[] = ctx.mode === 'export' ? ['verified'] : ['verified', 'submitted'];

  const records = await tx
    .select()
    .from(pimpinanUnitTable)
    .where(and(eq(pimpinanUnitTable.prodiId, ctx.prodiId), eq(pimpinanUnitTable.periodId, ctx.period.id), isNull(pimpinanUnitTable.deletedAt), inArray(pimpinanUnitTable.status, statuses)))
    .orderBy(asc(pimpinanUnitTable.createdAt));

  const rows: BodyRow[] = records.map((record) => ({
    variant: 'data',
    entry: { entityType: 'pimpinan_unit', id: record.id, status: record.status as EntryStatus },
    cells: [
      { v: record.unitKerja, kind: 'text', align: 'left' },
      { v: record.namaKetua, kind: 'text', align: 'left' },
      { v: record.periodeJabatan, kind: 'text', align: 'left' },
      { v: record.pendidikanTerakhir, kind: 'text', align: 'left' },
      { v: record.jabatanFungsional, kind: 'text', align: 'left' },
      { v: record.tupoksi, kind: 'text', align: 'left' },
    ],
  }));

  return {
    code: definition.code,
    title: `Tabel ${definition.code} ${definition.title}`,
    header: [[{ label: 'Unit Kerja' }, { label: 'Nama Ketua' }, { label: 'Periode Jabatan' }, { label: 'Pendidikan Terakhir' }, { label: 'Jabatan Fungsional' }, { label: 'Tugas Pokok dan Fungsi' }]],
    columnCount: COLUMN_COUNT,
    rows,
    footer: [],
    notes: ['Keterangan: Data yang ditulis dalam tabel ini termasuk Unit Penjaminan Mutu'],
  };
}
