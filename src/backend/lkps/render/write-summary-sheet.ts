import type ExcelJS from 'exceljs';
import { tableStatusLabels } from '@shared/constants/table-status-labels';
import type { TableModel } from '@shared/types/table-model.type';

const HEADER_FILL: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F3F5' } };
const FOOTER_FILL: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8F9FA' } };
const THIN_BORDER_SIDE: ExcelJS.Border = { style: 'thin', color: { argb: 'FFD0D7DE' } };
const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: THIN_BORDER_SIDE,
  left: THIN_BORDER_SIDE,
  bottom: THIN_BORDER_SIDE,
  right: THIN_BORDER_SIDE,
};

const HEADERS = ['Kode', 'Judul Tabel', 'Status', 'Baris Terverifikasi', 'Baris Tidak Masuk Ekspor', 'Entri Tanpa Bukti'] as const;

/**
 * Writes the `Ringkasan` worksheet at the end of a full LKPS export (FR-13 AC6, TRD §18):
 * one row per official table with code, title, status label, verified rows, excluded rows, and
 * entries without evidence, plus a computed total row (no Excel formulas).
 */
export function writeSummarySheet(ws: ExcelJS.Worksheet, models: TableModel[]): void {
  ws.mergeCells(1, 1, 1, HEADERS.length);
  const titleCell = ws.getCell(1, 1);
  titleCell.value = 'Ringkasan Kelengkapan Tabel LKPS';
  titleCell.font = { bold: true, size: 12 };
  titleCell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };

  for (let col = 1; col <= HEADERS.length; col += 1) {
    const cell = ws.getCell(2, col);
    cell.value = HEADERS[col - 1];
    cell.font = { bold: true, size: 10 };
    cell.fill = HEADER_FILL;
    cell.border = THIN_BORDER;
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  }

  let totalVerified = 0;
  let totalExcluded = 0;
  let totalMissingEvidence = 0;
  let rowIdx = 3;

  for (const model of models) {
    const excluded = model.stats.submitted + model.stats.draftOrReturned;
    const statusLabel = model.isNihil ? `${tableStatusLabels[model.status]} (Nihil)` : tableStatusLabels[model.status];

    totalVerified += model.stats.verified;
    totalExcluded += excluded;
    totalMissingEvidence += model.stats.missingEvidence;

    const values: (string | number)[] = [model.code, model.title, statusLabel, model.stats.verified, excluded, model.stats.missingEvidence];
    values.forEach((value, idx) => {
      const cell = ws.getCell(rowIdx, idx + 1);
      cell.value = value;
      cell.font = { size: 10 };
      cell.border = THIN_BORDER;
      if (typeof value === 'number') {
        cell.numFmt = '0';
        cell.alignment = { horizontal: 'right', vertical: 'middle', wrapText: true };
      } else {
        cell.alignment = { horizontal: idx === 0 ? 'center' : 'left', vertical: 'middle', wrapText: true };
      }
    });

    rowIdx += 1;
  }

  ws.mergeCells(rowIdx, 1, rowIdx, 3);
  const footerLabel = ws.getCell(rowIdx, 1);
  footerLabel.value = 'Jumlah';
  for (let col = 1; col <= 3; col += 1) {
    const cell = ws.getCell(rowIdx, col);
    cell.font = { bold: true, size: 10 };
    cell.fill = FOOTER_FILL;
    cell.border = THIN_BORDER;
    cell.alignment = { horizontal: 'right', vertical: 'middle', wrapText: true };
  }

  const totals = [totalVerified, totalExcluded, totalMissingEvidence];
  totals.forEach((total, idx) => {
    const cell = ws.getCell(rowIdx, idx + 4);
    cell.value = total;
    cell.numFmt = '0';
    cell.font = { bold: true, size: 10 };
    cell.fill = FOOTER_FILL;
    cell.border = THIN_BORDER;
    cell.alignment = { horizontal: 'right', vertical: 'middle', wrapText: true };
  });

  const widths = [12, 54, 24, 20, 24, 20];
  widths.forEach((width, idx) => {
    ws.getColumn(idx + 1).width = width;
  });
}
