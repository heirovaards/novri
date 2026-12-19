import type ExcelJS from 'exceljs';
import type { CompiledTableCore } from '@shared/types/table-model.type';
import { writeTableSheet, type WriteTableSheetOptions } from './write-table-sheet';

/** Writes the `Daftar PS` worksheet (PRD §8.2), omitting the `(1) (2) …` column-number row. */
export function writeDaftarPsSheet(ws: ExcelJS.Worksheet, model: CompiledTableCore, opts: WriteTableSheetOptions = {}): void {
  writeTableSheet(ws, model, {
    ...opts,
    skipColumnNumbers: true,
  });
}
