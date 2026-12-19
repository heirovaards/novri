import ExcelJS from 'exceljs';
import type { TableModel } from '@shared/types/table-model.type';
import type { IdentitasModels } from '../compilers/compile-identitas';
import type { EvidenceMode, EvidenceZipEntry } from './resolve-evidence-cell';
import { writeCoverSheet } from './write-cover-sheet';
import { writeDaftarPsSheet } from './write-daftar-ps-sheet';
import { writeIdentitasSheet } from './write-identitas-sheet';
import { writeSummarySheet } from './write-summary-sheet';
import { writeTableSheet } from './write-table-sheet';
import { writeTimPenyusunSheet } from './write-tim-penyusun-sheet';

export type ExportScope = 'table' | 'criterion' | 'full';

export type BuildLkpsWorkbookMeta = {
  prodi: string;
  fakultas: string;
  perguruanTinggi: string;
  tsLabel: string;
  exportedAt: Date;
  exportedBy: string;
  orgChart?: { fileId: string; name: string } | null;
  baseUrl?: string;
};

export type BuildLkpsWorkbookInput = {
  models: TableModel[];
  identitas?: IdentitasModels;
  scope: ExportScope;
  evidenceMode: EvidenceMode;
  meta: BuildLkpsWorkbookMeta;
  onZipEntry?: (entry: EvidenceZipEntry) => void;
};

/**
 * Assembles an LKPS Excel workbook in the exact sheet order of TRD §18:
 * - `full`: `Sampul`, `Identitas`, `Daftar PS`, `Tim Penyusun`, the 31 tables in instrument order, `Ringkasan`.
 * - `criterion` / `table`: only the requested official table sheets.
 */
export async function buildLkpsWorkbook(input: BuildLkpsWorkbookInput): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'LKPS';
  workbook.created = input.meta.exportedAt;

  const sheetOpts = {
    evidenceMode: input.evidenceMode,
    baseUrl: input.meta.baseUrl,
    onZipEntry: input.onZipEntry,
  };

  if (input.scope === 'full') {
    const coverWs = workbook.addWorksheet('Sampul');
    writeCoverSheet(coverWs, {
      ...input.meta,
      evidenceMode: input.evidenceMode,
      onZipEntry: input.onZipEntry,
    });

    if (input.identitas) {
      writeIdentitasSheet(workbook.addWorksheet('Identitas'), input.identitas.pengusul, sheetOpts);
      writeDaftarPsSheet(workbook.addWorksheet('Daftar PS'), input.identitas.daftarPs, sheetOpts);
      writeTimPenyusunSheet(workbook.addWorksheet('Tim Penyusun'), input.identitas.timPenyusun, sheetOpts);
    }
  }

  for (const model of input.models) {
    const ws = workbook.addWorksheet(model.code);
    writeTableSheet(ws, model, sheetOpts);
  }

  if (input.scope === 'full') {
    writeSummarySheet(workbook.addWorksheet('Ringkasan'), input.models);
  }

  const raw = await workbook.xlsx.writeBuffer();
  return Buffer.from(raw);
}
