import type ExcelJS from 'exceljs';
import type { BodyRow, Cell, CompiledTableCore, HeaderCell, TableModel } from '@shared/types/table-model.type';
import { resolveEvidenceCell, type EvidenceMode, type EvidenceZipEntry } from './resolve-evidence-cell';

export type WriteTableSheetOptions = {
  evidenceMode?: EvidenceMode;
  baseUrl?: string;
  skipColumnNumbers?: boolean;
  /** Override ZIP path folder for evidence cells on this sheet (used for Identitas period attachments). */
  evidenceZipFolder?: string;
  onZipEntry?: (entry: EvidenceZipEntry) => void;
};

/**
 * The only documented exception to the column-number row rule (Phase 16 step 1, PRD §8.1–§8.3 & §8.34):
 * Table 6 and the Identitas sheets omit `(1) (2) …`.
 */
const SKIP_COLUMN_NUMBER_CODES = new Set(['6', 'Identitas', 'Daftar PS', 'Tim Penyusun']);

const HEADER_FILL: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F3F5' } };
const FOOTER_FILL: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8F9FA' } };
const BANNER_FILL: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFDECEC' } };

const THIN_BORDER_SIDE: ExcelJS.Border = { style: 'thin', color: { argb: 'FFD0D7DE' } };
const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: THIN_BORDER_SIDE,
  left: THIN_BORDER_SIDE,
  bottom: THIN_BORDER_SIDE,
  right: THIN_BORDER_SIDE,
};

const MIN_COL_WIDTH = 8;
const MAX_COL_WIDTH = 60;

function isFullTableModel(model: TableModel | CompiledTableCore): model is TableModel {
  return 'status' in model && 'stats' in model;
}

function horizontalAlignOf(cell: Cell): 'left' | 'right' | 'center' {
  if (cell.align) return cell.align;
  const kind = cell.kind ?? 'text';
  if (kind === 'check') return 'center';
  if (kind === 'int' || kind === 'dec' || kind === 'money_juta' || kind === 'percent') return 'right';
  return 'left';
}

function trackWidth(widths: number[], col: number, text: string, span = 1): void {
  if (span !== 1) return;
  const longestLine = text.split('\n').reduce((max, line) => Math.max(max, line.length), 0);
  const idx = col - 1;
  widths[idx] = Math.max(widths[idx] ?? MIN_COL_WIDTH, longestLine + 3);
}

function styleRange(
  ws: ExcelJS.Worksheet,
  startRow: number,
  startCol: number,
  endRow: number,
  endCol: number,
  style: {
    border?: Partial<ExcelJS.Borders>;
    fill?: ExcelJS.Fill;
    font?: Partial<ExcelJS.Font>;
    alignment?: Partial<ExcelJS.Alignment>;
  },
): void {
  for (let r = startRow; r <= endRow; r += 1) {
    for (let c = startCol; c <= endCol; c += 1) {
      const target = ws.getCell(r, c);
      if (style.border) target.border = style.border;
      if (style.fill) target.fill = style.fill;
      if (style.font) target.font = { ...target.font, ...style.font };
      if (style.alignment) target.alignment = { ...target.alignment, ...style.alignment };
    }
  }
}

function applyCellValue(
  wsCell: ExcelJS.Cell,
  cell: Cell,
  ctx: {
    tableCode: string;
    rowIndex: number;
    evidenceMode: EvidenceMode;
    baseUrl?: string;
    zipFolder?: string;
    onZipEntry?: (entry: EvidenceZipEntry) => void;
  },
): { displayText: string; isLink: boolean } {
  if (cell.kind === 'evidence') {
    const resolved = resolveEvidenceCell(cell, ctx.evidenceMode, {
      tableCode: ctx.tableCode,
      rowIndex: ctx.rowIndex,
      baseUrl: ctx.baseUrl,
      zipFolder: ctx.zipFolder,
      onZipEntry: ctx.onZipEntry,
    });
    if (resolved.hyperlink) {
      wsCell.value = { text: resolved.text, hyperlink: resolved.hyperlink };
      return { displayText: resolved.text, isLink: true };
    }
    wsCell.value = resolved.text.length > 0 ? resolved.text : null;
    return { displayText: resolved.text, isLink: false };
  }

  if (cell.v === null || typeof cell.v === 'undefined' || cell.v === '') {
    wsCell.value = null;
    return { displayText: '', isLink: false };
  }

  if (cell.kind === 'check') {
    wsCell.value = '√';
    return { displayText: '√', isLink: false };
  }

  const kind = cell.kind ?? 'text';
  if (kind === 'int' || kind === 'dec' || kind === 'money_juta' || kind === 'percent') {
    const numeric = typeof cell.v === 'number' ? cell.v : Number(cell.v);
    if (Number.isFinite(numeric)) {
      if (kind === 'int') {
        wsCell.value = numeric;
        wsCell.numFmt = '0';
        return { displayText: String(numeric), isLink: false };
      }
      if (kind === 'dec') {
        wsCell.value = numeric;
        wsCell.numFmt = '0.00';
        return { displayText: numeric.toFixed(2), isLink: false };
      }
      if (kind === 'money_juta') {
        const juta = numeric / 1_000_000;
        wsCell.value = juta;
        wsCell.numFmt = '#,##0.00';
        return { displayText: juta.toFixed(2), isLink: false };
      }
      // percent: TRD §18 specifies `0.0` with "%" in the column header, not the cell.
      wsCell.value = numeric;
      wsCell.numFmt = '0.0';
      return { displayText: numeric.toFixed(1), isLink: false };
    }
  }

  const text = String(cell.v);
  wsCell.value = text;
  return { displayText: text, isLink: false };
}

function writeHeaderRows(ws: ExcelJS.Worksheet, header: HeaderCell[][], startRow: number, widths: number[]): number {
  const occupied = new Set<string>();
  let currentRow = startRow;

  for (const headerRow of header) {
    let col = 1;
    for (const head of headerRow) {
      while (occupied.has(`${currentRow}:${col}`)) col += 1;

      const colSpan = Math.max(1, head.colSpan ?? 1);
      const rowSpan = Math.max(1, head.rowSpan ?? 1);
      const endRow = currentRow + rowSpan - 1;
      const endCol = col + colSpan - 1;

      for (let r = currentRow; r <= endRow; r += 1) {
        for (let c = col; c <= endCol; c += 1) {
          occupied.add(`${r}:${c}`);
        }
      }

      ws.getCell(currentRow, col).value = head.label;
      if (colSpan > 1 || rowSpan > 1) {
        ws.mergeCells(currentRow, col, endRow, endCol);
      }

      styleRange(ws, currentRow, col, endRow, endCol, {
        fill: HEADER_FILL,
        border: THIN_BORDER,
        font: { bold: true, size: 10 },
        alignment: { horizontal: 'center', vertical: 'middle', wrapText: true },
      });

      trackWidth(widths, col, head.label, colSpan);
      col = endCol + 1;
    }
    currentRow += 1;
  }

  return currentRow;
}

function writeBodyRows(
  ws: ExcelJS.Worksheet,
  rows: BodyRow[],
  startRow: number,
  widths: number[],
  ctx: {
    tableCode: string;
    evidenceMode: EvidenceMode;
    baseUrl?: string;
    zipFolder?: string;
    onZipEntry?: (entry: EvidenceZipEntry) => void;
  },
): number {
  const occupied = new Set<string>();
  let currentRow = startRow;
  let dataRowIndex = 0;

  for (const row of rows) {
    const variant = row.variant ?? 'data';
    if (variant === 'data') dataRowIndex += 1;

    let col = 1;
    for (const cell of row.cells) {
      while (occupied.has(`${currentRow}:${col}`)) col += 1;

      const colSpan = Math.max(1, cell.colSpan ?? 1);
      const rowSpan = Math.max(1, cell.rowSpan ?? 1);
      const endRow = currentRow + rowSpan - 1;
      const endCol = col + colSpan - 1;

      for (let r = currentRow; r <= endRow; r += 1) {
        for (let c = col; c <= endCol; c += 1) {
          occupied.add(`${r}:${c}`);
        }
      }

      const target = ws.getCell(currentRow, col);
      const { displayText, isLink } = applyCellValue(target, cell, {
        tableCode: ctx.tableCode,
        rowIndex: Math.max(1, dataRowIndex),
        evidenceMode: ctx.evidenceMode,
        baseUrl: ctx.baseUrl,
        zipFolder: ctx.zipFolder,
        onZipEntry: ctx.onZipEntry,
      });

      if (colSpan > 1 || rowSpan > 1) {
        ws.mergeCells(currentRow, col, endRow, endCol);
      }

      const isGroup = variant === 'group';
      const isDerived = variant === 'derived';
      const isSubheader = variant === 'subheader';

      const font: Partial<ExcelJS.Font> = {
        size: 10,
        bold: Boolean(isGroup || isSubheader || cell.bold),
        italic: isDerived,
        ...(isLink ? { color: { argb: 'FF1D4ED8' }, underline: true } : {}),
      };

      const alignment: Partial<ExcelJS.Alignment> = {
        horizontal: isGroup || isSubheader ? (cell.align ?? 'left') : horizontalAlignOf(cell),
        vertical: 'middle',
        wrapText: true,
        ...(cell.indent ? { indent: 2 } : {}),
      };

      styleRange(ws, currentRow, col, endRow, endCol, {
        border: THIN_BORDER,
        ...(isSubheader ? { fill: HEADER_FILL } : {}),
        font,
        alignment,
      });

      trackWidth(widths, col, displayText, colSpan);
      col = endCol + 1;
    }

    currentRow += 1;
  }

  return currentRow;
}

/**
 * Renders one compiled official table (or Identitas table core) onto an ExcelJS worksheet per
 * TRD §18 and PRD FR-13 AC3–AC5. No Excel formulas are emitted: all aggregates come verbatim from
 * the compiled `TableModel` so on-screen preview and Excel export can never disagree.
 */
export function writeTableSheet(ws: ExcelJS.Worksheet, model: TableModel | CompiledTableCore, opts: WriteTableSheetOptions = {}): void {
  const columnCount = Math.max(1, model.columnCount);
  const evidenceMode: EvidenceMode = opts.evidenceMode ?? 'url';
  const widths = Array.from({ length: columnCount }, () => MIN_COL_WIDTH);

  let rowCursor = 1;

  // Row 1: Title
  ws.getCell(rowCursor, 1).value = model.title;
  if (columnCount > 1) ws.mergeCells(rowCursor, 1, rowCursor, columnCount);
  styleRange(ws, rowCursor, 1, rowCursor, columnCount, {
    font: { bold: true, size: 12 },
    alignment: { horizontal: 'left', vertical: 'middle', wrapText: true },
  });
  rowCursor += 1;

  // Optional red banner row when the official table is not complete (FR-13 AC5)
  if (isFullTableModel(model) && model.status !== 'complete') {
    const unverifiedCount = model.stats.submitted + model.stats.draftOrReturned;
    const missingEvidenceCount = model.stats.missingEvidence;
    ws.getCell(rowCursor, 1).value = `BELUM LENGKAP: ${unverifiedCount} entri belum terverifikasi, ${missingEvidenceCount} entri tanpa bukti`;
    if (columnCount > 1) ws.mergeCells(rowCursor, 1, rowCursor, columnCount);
    styleRange(ws, rowCursor, 1, rowCursor, columnCount, {
      fill: BANNER_FILL,
      border: THIN_BORDER,
      font: { bold: true, size: 10, color: { argb: 'FFB91C1C' } },
      alignment: { horizontal: 'left', vertical: 'middle', wrapText: true },
    });
    rowCursor += 1;
  }

  // Optional preamble rows (e.g. Roadmap period attachment above 3.A.2 / 4.A.2)
  if (model.preamble && model.preamble.length > 0) {
    for (const item of model.preamble) {
      ws.getCell(rowCursor, 1).value = item.label;
      styleRange(ws, rowCursor, 1, rowCursor, 1, {
        font: { bold: true, size: 10 },
        alignment: { horizontal: 'left', vertical: 'middle', wrapText: true },
      });
      trackWidth(widths, 1, item.label, 1);

      const valueCol = Math.min(2, columnCount);
      const valueCell = ws.getCell(rowCursor, valueCol);
      const { displayText, isLink } = applyCellValue(valueCell, item.cell, {
        tableCode: model.code,
        rowIndex: 0,
        evidenceMode,
        baseUrl: opts.baseUrl,
        zipFolder: 'bukti/lampiran',
        onZipEntry: opts.onZipEntry,
      });
      if (columnCount > valueCol) ws.mergeCells(rowCursor, valueCol, rowCursor, columnCount);
      styleRange(ws, rowCursor, valueCol, rowCursor, columnCount, {
        font: { size: 10, ...(isLink ? { color: { argb: 'FF1D4ED8' }, underline: true } : {}) },
        alignment: { horizontal: horizontalAlignOf(item.cell), vertical: 'middle', wrapText: true },
      });
      trackWidth(widths, valueCol, displayText, columnCount - valueCol + 1);
      rowCursor += 1;
    }
  }

  // Header rows
  if (model.header.length > 0) {
    rowCursor = writeHeaderRows(ws, model.header, rowCursor, widths);

    // Column-number row `(1) (2) …` (skipped for Table 6 and Identitas sheets)
    const skipColumnNumbers = opts.skipColumnNumbers ?? SKIP_COLUMN_NUMBER_CODES.has(model.code);
    if (!skipColumnNumbers) {
      for (let c = 1; c <= columnCount; c += 1) {
        const cell = ws.getCell(rowCursor, c);
        cell.value = `(${c})`;
        cell.fill = HEADER_FILL;
        cell.border = THIN_BORDER;
        cell.font = { size: 9, color: { argb: 'FF5C6672' } };
        cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      }
      rowCursor += 1;
    }
  }

  // Body rows
  rowCursor = writeBodyRows(ws, model.rows, rowCursor, widths, {
    tableCode: model.code,
    evidenceMode,
    baseUrl: opts.baseUrl,
    zipFolder: opts.evidenceZipFolder,
    onZipEntry: opts.onZipEntry,
  });

  // Footer rows
  for (const footerRow of model.footer) {
    const labelSpan = Math.max(1, footerRow.labelColSpan);
    ws.getCell(rowCursor, 1).value = footerRow.label;
    if (labelSpan > 1) ws.mergeCells(rowCursor, 1, rowCursor, labelSpan);
    styleRange(ws, rowCursor, 1, rowCursor, labelSpan, {
      fill: FOOTER_FILL,
      border: THIN_BORDER,
      font: { bold: true, size: 10 },
      alignment: { horizontal: 'right', vertical: 'middle', wrapText: true },
    });
    trackWidth(widths, 1, footerRow.label, labelSpan);

    let col = labelSpan + 1;
    for (const cell of footerRow.cells) {
      const colSpan = Math.max(1, cell.colSpan ?? 1);
      const endCol = col + colSpan - 1;
      const target = ws.getCell(rowCursor, col);
      const { displayText, isLink } = applyCellValue(target, cell, {
        tableCode: model.code,
        rowIndex: 0,
        evidenceMode,
        baseUrl: opts.baseUrl,
        zipFolder: opts.evidenceZipFolder,
        onZipEntry: opts.onZipEntry,
      });
      if (colSpan > 1) ws.mergeCells(rowCursor, col, rowCursor, endCol);
      styleRange(ws, rowCursor, col, rowCursor, endCol, {
        fill: FOOTER_FILL,
        border: THIN_BORDER,
        font: { bold: true, size: 10, ...(isLink ? { color: { argb: 'FF1D4ED8' }, underline: true } : {}) },
        alignment: { horizontal: horizontalAlignOf(cell), vertical: 'middle', wrapText: true },
      });
      trackWidth(widths, col, displayText, colSpan);
      col = endCol + 1;
    }

    rowCursor += 1;
  }

  // Blank row + notes
  const notes = isFullTableModel(model) && model.isNihil && model.nihilNote ? [model.nihilNote, ...model.notes] : model.notes;
  if (notes.length > 0) {
    rowCursor += 1; // blank separator row
    for (const note of notes) {
      ws.getCell(rowCursor, 1).value = note;
      if (columnCount > 1) ws.mergeCells(rowCursor, 1, rowCursor, columnCount);
      styleRange(ws, rowCursor, 1, rowCursor, columnCount, {
        font: { size: 9, color: { argb: 'FF5C6672' } },
        alignment: { horizontal: 'left', vertical: 'middle', wrapText: true },
      });
      rowCursor += 1;
    }
  }

  // Apply clamped column widths (min 8, max 60)
  for (let c = 1; c <= columnCount; c += 1) {
    ws.getColumn(c).width = Math.min(MAX_COL_WIDTH, Math.max(MIN_COL_WIDTH, widths[c - 1] ?? MIN_COL_WIDTH));
  }
}
