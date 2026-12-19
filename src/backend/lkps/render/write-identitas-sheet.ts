import type ExcelJS from 'exceljs';
import type { CompiledTableCore } from '@shared/types/table-model.type';
import { writeTableSheet, type WriteTableSheetOptions } from './write-table-sheet';

/**
 * Writes the `Identitas` worksheet (PRD §8.1). Skips the column-number row and routes the three
 * SK period-attachment rows into `bukti/lampiran/` when exporting a ZIP.
 */
export function writeIdentitasSheet(ws: ExcelJS.Worksheet, model: CompiledTableCore, opts: WriteTableSheetOptions = {}): void {
  writeTableSheet(ws, model, {
    ...opts,
    skipColumnNumbers: true,
    evidenceZipFolder: 'bukti/lampiran',
  });
}
