import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { BodyRow, Cell, CompileCtx, CompiledTableCore } from '@shared/types/table-model.type';
import type { db } from '../../db/client';
import { timPenyusunTable } from '../../db/tables/tim-penyusun.table';
import { buildNihilRow } from './helpers/build-nihil-row';
import { formatDateInstrument } from '@shared/format/format-date-instrument';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const COLUMN_COUNT = 2;

/**
 * Identitas Tim Penyusun (PRD §8.3): one block per member — Nama, NIDN, Jabatan, Tanggal
 * Pengisian, Tanda Tangan — as the instrument prints it, with no column header, because the
 * instrument's page is a signature block rather than a table.
 *
 * Every row of a block carries the same `entry`, which is what tells a renderer (and a reader)
 * which five lines belong to one member; no separator row is emitted, because an empty cell may
 * not stand in for "no value".
 *
 * Members are ordered by insertion, the order the prodi entered the team in, with Nama as a
 * tie-break: PRD §8.3 gives no order.
 */
export async function compileIdentitasTimPenyusun(tx: typeof db | Tx, ctx: CompileCtx): Promise<CompiledTableCore> {
  const statuses: EntryStatus[] = ctx.mode === 'export' ? ['verified'] : ['verified', 'submitted'];

  const members = await tx
    .select({
      id: timPenyusunTable.id,
      status: timPenyusunTable.status,
      nama: timPenyusunTable.nama,
      nidn: timPenyusunTable.nidn,
      jabatan: timPenyusunTable.jabatan,
      tanggalPengisian: timPenyusunTable.tanggalPengisian,
    })
    .from(timPenyusunTable)
    .where(
      and(eq(timPenyusunTable.prodiId, ctx.prodiId), eq(timPenyusunTable.periodId, ctx.period.id), isNull(timPenyusunTable.deletedAt), inArray(timPenyusunTable.status, statuses)),
    )
    .orderBy(asc(timPenyusunTable.createdAt), asc(timPenyusunTable.nama));

  const rows: BodyRow[] = members.flatMap((member) => {
    const entry: BodyRow['entry'] = { entityType: 'tim_penyusun', id: member.id, status: member.status as EntryStatus };
    return [
      blockRow('Nama', textCell(member.nama), entry),
      blockRow('NIDN', textCell(member.nidn), entry),
      blockRow('Jabatan', textCell(member.jabatan), entry),
      blockRow('Tanggal Pengisian', textCell(formatDateInstrument(member.tanggalPengisian)), entry),
      // The one deliberately empty cell in the model: the member signs here by hand, and "—"
      // cannot be signed over (PRD §8.3, phase 07 "Rules to honour").
      blockRow('Tanda Tangan', { v: '', kind: 'text', align: 'left' }, entry),
    ];
  });

  return {
    code: 'Tim Penyusun',
    title: 'Identitas Tim Penyusun',
    header: [],
    columnCount: COLUMN_COUNT,
    rows: rows.length === 0 ? [buildNihilRow(COLUMN_COUNT)] : rows,
    footer: [],
    notes: [],
  };
}

function blockRow(label: string, cell: Cell, entry: BodyRow['entry']): BodyRow {
  return { variant: 'data', entry, cells: [{ v: label, kind: 'text', align: 'left' }, cell] };
}

function textCell(value: string | null): Cell {
  return { v: value ?? null, kind: 'text', align: 'left' };
}
