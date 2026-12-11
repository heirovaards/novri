import type ExcelJS from 'exceljs';
import { formatDateTimeId } from '@shared/format/format-date-time-id';
import { resolveEvidenceCell, type EvidenceMode, type EvidenceZipEntry } from './resolve-evidence-cell';

export type CoverSheetMeta = {
  prodi: string;
  fakultas: string;
  perguruanTinggi: string;
  tsLabel: string;
  exportedAt: Date;
  exportedBy: string;
  orgChart?: { fileId: string; name: string } | null;
  evidenceMode?: EvidenceMode;
  baseUrl?: string;
  onZipEntry?: (entry: EvidenceZipEntry) => void;
};

const LABEL_FILL: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F3F5' } };
const THIN_BORDER_SIDE: ExcelJS.Border = { style: 'thin', color: { argb: 'FFD0D7DE' } };
const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: THIN_BORDER_SIDE,
  left: THIN_BORDER_SIDE,
  bottom: THIN_BORDER_SIDE,
  right: THIN_BORDER_SIDE,
};

/**
 * Writes the `Sampul` (cover) worksheet of a full LKPS workbook (TRD §18, Phase 16 step 3).
 */
export function writeCoverSheet(ws: ExcelJS.Worksheet, meta: CoverSheetMeta): void {
  ws.mergeCells('A1:B1');
  const titleCell = ws.getCell('A1');
  titleCell.value = 'Laporan Kinerja Program Studi (LKPS)';
  titleCell.font = { bold: true, size: 16 };
  titleCell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
  ws.getRow(1).height = 28;

  ws.mergeCells('A2:B2');
  const subtitleCell = ws.getCell('A2');
  subtitleCell.value = 'Instrumen APS 2.1 Program Sarjana — LAM INFOKOM';
  subtitleCell.font = { italic: true, size: 11, color: { argb: 'FF5C6672' } };
  subtitleCell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };

  const orgChartResolved = meta.orgChart
    ? resolveEvidenceCell(
        {
          v: meta.orgChart.name,
          kind: 'evidence',
          evidence: [{ fileId: meta.orgChart.fileId, name: meta.orgChart.name }],
        },
        meta.evidenceMode ?? 'url',
        {
          tableCode: 'Gambar 1.A',
          rowIndex: 1,
          baseUrl: meta.baseUrl,
          zipFolder: 'bukti/lampiran',
          onZipEntry: meta.onZipEntry,
        },
      )
    : { text: 'Belum diunggah' };

  const rows: { label: string; value: string; hyperlink?: string }[] = [
    { label: 'Program Studi', value: meta.prodi },
    { label: 'Fakultas / UPPS', value: meta.fakultas },
    { label: 'Perguruan Tinggi', value: meta.perguruanTinggi },
    { label: 'Tahun Akademik (TS)', value: meta.tsLabel },
    { label: 'Waktu Ekspor (WIB)', value: `${formatDateTimeId(meta.exportedAt)} WIB` },
    { label: 'Diekspor Oleh', value: meta.exportedBy },
    { label: 'Gambar 1.A (Struktur Organisasi)', value: orgChartResolved.text, hyperlink: orgChartResolved.hyperlink },
  ];

  let rowIdx = 4;
  for (const row of rows) {
    const labelCell = ws.getCell(rowIdx, 1);
    labelCell.value = row.label;
    labelCell.font = { bold: true, size: 10 };
    labelCell.fill = LABEL_FILL;
    labelCell.border = THIN_BORDER;
    labelCell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };

    const valueCell = ws.getCell(rowIdx, 2);
    if (row.hyperlink) {
      valueCell.value = { text: row.value, hyperlink: row.hyperlink };
      valueCell.font = { size: 10, color: { argb: 'FF1D4ED8' }, underline: true };
    } else {
      valueCell.value = row.value;
      valueCell.font = { size: 10 };
    }
    valueCell.border = THIN_BORDER;
    valueCell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };

    rowIdx += 1;
  }

  ws.getColumn(1).width = 34;
  ws.getColumn(2).width = 56;
}
