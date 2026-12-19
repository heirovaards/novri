import type ExcelJS from 'exceljs';
import type { CompiledTableCore } from '@shared/types/table-model.type';
import { writeTableSheet, type WriteTableSheetOptions } from './write-table-sheet';

/** Writes the `Tim Penyusun` signature-block worksheet (PRD §8.3), with no column-number row. */
export function writeTimPenyusunSheet(ws: ExcelJS.Worksheet, model: CompiledTableCore, opts: WriteTableSheetOptions = {}): void {
  writeTableSheet(ws, model, {
    ...opts,
    skipColumnNumbers: true,
  });
}
