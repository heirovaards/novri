import { and, eq, inArray, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { BodyRow, Cell, CompileCtx, CompiledTableCore } from '@shared/types/table-model.type';
import type { db } from '../../db/client';
import { fileTable } from '../../db/tables/file.table';
import { identitasPengusulTable } from '../../db/tables/identitas-pengusul.table';
import { periodAttachmentTable } from '../../db/tables/period-attachment.table';
import { refOptionTable } from '../../db/tables/ref-option.table';
import { buildEvidenceCell } from './helpers/build-evidence-cell';
import { formatDateInstrument } from '@shared/format/format-date-instrument';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * The three SK copies the instrument asks for in its Keterangan footnotes, in PRD §8.1's order.
 * They are **period attachments**, not entry evidence, so they are read from `period_attachment`
 * and not through `loadEntryEvidenceMap`.
 */
const ATTACHMENT_ROWS = [
  { kind: 'sk_pendirian', label: 'Lampiran: SK Pendirian PT' },
  { kind: 'sk_pembukaan', label: 'Lampiran: SK Pembukaan PS' },
  { kind: 'sk_akreditasi', label: 'Lampiran: SK Akreditasi PS terbaru' },
] as const;

/**
 * The instrument's Keterangan block under the Identitas Pengusul sheet. PRD §8.1 names these
 * ("the Keterangan footnotes 1–3 from the instrument") but does not print them, so the wording
 * is kept here, in one place, to be corrected in one edit if the instrument is checked again.
 */
// [CONFIRM A-10] These four lines are NOT traceable to a source document. PRD §8.1 says only
// "the Keterangan footnotes 1–3 from the instrument", and no copy of the instrument is in the
// repository, so the wording below is a reconstruction and must be checked against the real
// LAM INFOKOM form before an export is submitted. It is isolated here, per CLAUDE.md §7.9, so
// correcting it is a one-place edit.
const KETERANGAN_NOTES = [
  'Keterangan:',
  '1) Lampirkan salinan Surat Keputusan Pendirian Perguruan Tinggi.',
  '2) Lampirkan salinan Surat Keputusan Pembukaan Program Studi.',
  '3) Lampirkan salinan Surat Keputusan Akreditasi Program Studi terbaru.',
];

/**
 * Identitas Pengusul as the instrument prints it (PRD §8.1): a two-column "Keterangan / Isian"
 * sheet in the order the field table lists, then the Keterangan footnotes.
 *
 * E-Mail and Website share one row, "E-Mail dan Website", per the field table's own note.
 *
 * The sheet keeps all nineteen Keterangan rows even when no record qualifies for the mode: the
 * instrument always prints them, and an absent value renders "—" rather than vanishing.
 */
export async function compileIdentitasPengusul(tx: typeof db | Tx, ctx: CompileCtx): Promise<CompiledTableCore> {
  const statuses: EntryStatus[] = ctx.mode === 'export' ? ['verified'] : ['verified', 'submitted'];

  const [record] = await tx
    .select({
      id: identitasPengusulTable.id,
      status: identitasPengusulTable.status,
      perguruanTinggi: identitasPengusulTable.perguruanTinggi,
      upps: identitasPengusulTable.upps,
      jenisProgram: identitasPengusulTable.jenisProgram,
      namaPs: identitasPengusulTable.namaPs,
      alamat: identitasPengusulTable.alamat,
      telepon: identitasPengusulTable.telepon,
      email: identitasPengusulTable.email,
      website: identitasPengusulTable.website,
      skPtNomor: identitasPengusulTable.skPtNomor,
      skPtTanggal: identitasPengusulTable.skPtTanggal,
      skPtPejabat: identitasPengusulTable.skPtPejabat,
      skPsNomor: identitasPengusulTable.skPsNomor,
      skPsTanggal: identitasPengusulTable.skPsTanggal,
      skPsPejabat: identitasPengusulTable.skPsPejabat,
      tahunPertama: identitasPengusulTable.tahunPertama,
      peringkatLabel: refOptionTable.label,
      skAkreditasiNomor: identitasPengusulTable.skAkreditasiNomor,
    })
    .from(identitasPengusulTable)
    .leftJoin(refOptionTable, eq(refOptionTable.id, identitasPengusulTable.peringkatId))
    .where(
      and(
        eq(identitasPengusulTable.prodiId, ctx.prodiId),
        eq(identitasPengusulTable.periodId, ctx.period.id),
        isNull(identitasPengusulTable.deletedAt),
        inArray(identitasPengusulTable.status, statuses),
      ),
    )
    .limit(1);

  const attachments = await tx
    .select({ kind: periodAttachmentTable.kind, fileId: fileTable.id, name: fileTable.originalName })
    .from(periodAttachmentTable)
    .innerJoin(fileTable, eq(fileTable.id, periodAttachmentTable.fileId))
    .where(
      and(
        eq(periodAttachmentTable.periodId, ctx.period.id),
        inArray(
          periodAttachmentTable.kind,
          ATTACHMENT_ROWS.map((row) => row.kind),
        ),
      ),
    );

  const entry: BodyRow['entry'] | undefined = record ? { entityType: 'identitas_pengusul', id: record.id, status: record.status as EntryStatus } : undefined;

  const fieldRows: BodyRow[] = [
    keteranganRow('Perguruan Tinggi', textCell(record?.perguruanTinggi), entry),
    keteranganRow('Unit Pengelola Program Studi', textCell(record?.upps), entry),
    keteranganRow('Jenis Program', textCell(record?.jenisProgram), entry),
    keteranganRow('Nama Program Studi', textCell(record?.namaPs), entry),
    keteranganRow('Alamat', textCell(record?.alamat), entry),
    keteranganRow('Nomor Telepon', textCell(record?.telepon), entry),
    keteranganRow('E-Mail dan Website', textCell(joinLines(record?.email, record?.website)), entry),
    keteranganRow('Nomor SK Pendirian PT', textCell(record?.skPtNomor), entry),
    keteranganRow('Tanggal SK Pendirian PT', textCell(formatDateInstrument(record?.skPtTanggal)), entry),
    keteranganRow('Pejabat Penandatangan SK Pendirian PT', textCell(record?.skPtPejabat), entry),
    keteranganRow('Nomor SK Pembukaan PS', textCell(record?.skPsNomor), entry),
    keteranganRow('Tanggal SK Pembukaan PS', textCell(formatDateInstrument(record?.skPsTanggal)), entry),
    keteranganRow('Pejabat Penandatangan SK Pembukaan PS', textCell(record?.skPsPejabat), entry),
    // A year is an identifier, not a quantity: kind 'int' would print it with a thousands
    // separator ("2.019").
    keteranganRow('Tahun Pertama Kali Menerima Mahasiswa', textCell(record?.tahunPertama == null ? null : String(record.tahunPertama)), entry),
    keteranganRow('Peringkat Terbaru Akreditasi PS', textCell(record?.peringkatLabel), entry),
    keteranganRow('Nomor SK BAN-PT', textCell(record?.skAkreditasiNomor), entry),
  ];

  const attachmentBodyRows: BodyRow[] = ATTACHMENT_ROWS.map((row) =>
    keteranganRow(
      row.label,
      buildEvidenceCell(attachments.filter((file) => file.kind === row.kind).map((file) => ({ fileId: file.fileId, name: file.name }))),
    ),
  );

  return {
    code: 'Identitas',
    title: 'Identitas Pengusul',
    header: [[{ label: 'Keterangan' }, { label: 'Isian' }]],
    columnCount: 2,
    rows: [...fieldRows, ...attachmentBodyRows],
    footer: [],
    notes: KETERANGAN_NOTES,
  };
}

/** One "Keterangan / Isian" line. The attachment rows carry no entry: they are not entry data. */
function keteranganRow(label: string, cell: Cell, entry?: BodyRow['entry']): BodyRow {
  return { variant: 'data', cells: [{ v: label, kind: 'text', align: 'left' }, cell], ...(entry ? { entry } : {}) };
}

function textCell(value: string | null | undefined): Cell {
  return { v: value ?? null, kind: 'text', align: 'left' };
}

/** "E-Mail dan Website" is one cell holding both, one per line; neither present gives "—". */
function joinLines(...values: (string | null | undefined)[]): string | null {
  const present = values.filter((value): value is string => typeof value === 'string' && value.length > 0);
  return present.length === 0 ? null : present.join('\n');
}
