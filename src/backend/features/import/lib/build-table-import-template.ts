import ExcelJS from 'exceljs';
import type { TableImportContext, TableImportSpec } from './table-import-spec.type';

const VALIDATION_LAST_ROW = 1000;
const EXCEL_INLINE_LIST_MAX_LENGTH = 255;

function toColumnLetter(indexZeroBased: number): string {
  let n = indexZeroBased + 1;
  let result = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

/**
 * Generates a standalone `.xlsx` template workbook for a single `TableImportSpec`:
 * - Sheet 1 (data sheet): styled header row, 2 realistic placeholder sample rows, frozen header,
 *   and live Excel dropdown validations (automatically falling back to a hidden `_Referensi` sheet
 *   whenever a list exceeds Excel's 255-char inline limit or contains commas).
 * - Sheet 2 (`Petunjuk`): general import rules, table-specific notes, and a per-column reference guide.
 */
export async function buildTableImportTemplate(spec: TableImportSpec, ctx: TableImportContext): Promise<Buffer> {
  if (spec.buildTemplate) {
    return spec.buildTemplate(ctx);
  }

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Sistem Informasi LKPS';
  workbook.created = new Date();

  const dataSheetName = spec.sheetName.slice(0, 31);
  const dataSheet = workbook.addWorksheet(dataSheetName, {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  const headers = spec.columns.map((column) => column.header);
  const headerRow = dataSheet.addRow(headers);
  headerRow.height = 26;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FF1F2937' }, size: 10 };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF7ED' } };
    cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFD1D5DB' } },
      bottom: { style: 'medium', color: { argb: 'FFC2410C' } },
      left: { style: 'thin', color: { argb: 'FFE5E7EB' } },
      right: { style: 'thin', color: { argb: 'FFE5E7EB' } },
    };
  });

  const samples = spec.sampleRows(ctx);
  for (const sample of samples) {
    dataSheet.addRow(sample);
  }

  let refSheet: ExcelJS.Worksheet | null = null;
  let refColIndex = 0;

  const resolvedDropdowns: string[][] = [];

  spec.columns.forEach((column, colIdx) => {
    const colNumber = colIdx + 1;
    const colLetter = toColumnLetter(colIdx);
    dataSheet.getColumn(colNumber).width = column.width ?? Math.max(18, Math.min(42, column.header.length + 6));

    const rawOptions = typeof column.dropdown === 'function' ? column.dropdown(ctx) : (column.dropdown ?? []);
    const options = Array.from(new Set(rawOptions.map((item) => item.trim()).filter(Boolean)));
    resolvedDropdowns.push(options);

    if (options.length === 0) return;

    const inlineFormula = `"${options.map((item) => item.replace(/"/g, '""')).join(',')}"`;
    const canUseInline = inlineFormula.length <= EXCEL_INLINE_LIST_MAX_LENGTH && options.every((item) => !item.includes(','));

    let formula: string;
    if (canUseInline) {
      formula = inlineFormula;
    } else {
      if (!refSheet) {
        refSheet = workbook.addWorksheet('_Referensi', { state: 'veryHidden' });
      }
      const refLetter = toColumnLetter(refColIndex);
      refColIndex += 1;
      options.forEach((option, rowIdx) => {
        refSheet!.getCell(`${refLetter}${rowIdx + 1}`).value = option;
      });
      formula = `_Referensi!$${refLetter}$1:$${refLetter}$${options.length}`;
    }

    const allowBlank = column.allowBlank ?? !column.required;
    for (let row = 2; row <= VALIDATION_LAST_ROW; row++) {
      dataSheet.getCell(`${colLetter}${row}`).dataValidation = {
        type: 'list',
        allowBlank,
        formulae: [formula],
      };
    }
  });

  // Petunjuk sheet
  const guideSheet = workbook.addWorksheet('Petunjuk');
  guideSheet.getColumn(1).width = 30;
  guideSheet.getColumn(2).width = 14;
  guideSheet.getColumn(3).width = 56;
  guideSheet.getColumn(4).width = 48;

  const titleRow = guideSheet.addRow([`Petunjuk Pengisian — ${spec.filename.replace(/\.xlsx$/i, '')}`]);
  titleRow.font = { bold: true, size: 13, color: { argb: 'FFC2410C' } };
  guideSheet.addRow([]);

  const generalRules: string[] = [
    'Maksimum 2.000 baris data per berkas dan ukuran berkas maksimum 2 MB.',
    'Jangan mengubah nama atau urutan judul kolom pada baris 1 lembar data.',
    'Hapus atau timpa 2 baris contoh (baris 2 dan 3) sebelum mengunggah berkas.',
    spec.requiresOpenPeriod
      ? 'Baris LKPS/Identitas yang diimpor otomatis berstatus Draf agar Anda dapat melampirkan bukti (PDF/gambar) sebelum menekan Ajukan.'
      : 'Data Master yang diimpor langsung tersimpan sebagai data aktif.',
  ];
  if (spec.requiresOpenPeriod && ctx.period) {
    generalRules.push(
      `Periode aktif saat templat diunduh: TS = ${ctx.period.ts.startYear}/${ctx.period.ts.startYear + 1}, TS-1 = ${ctx.period.ts1.startYear}/${ctx.period.ts1.startYear + 1}, TS-2 = ${ctx.period.ts2.startYear}/${ctx.period.ts2.startYear + 1}, TS-3 = ${ctx.period.ts3.startYear}/${ctx.period.ts3.startYear + 1}.`,
    );
  }
  if (spec.requiresOpenPeriod) {
    generalRules.push('Kolom Tahun Akademik menerima label relatif (TS, TS-1, TS-2, TS-3) maupun format eksplisit (mis. 2025/2026).');
  }

  const rulesHeader = guideSheet.addRow(['Aturan Umum']);
  rulesHeader.font = { bold: true, size: 11 };
  for (const rule of [...generalRules, ...spec.instructions]) {
    guideSheet.addRow([`• ${rule}`]);
  }

  guideSheet.addRow([]);
  const colTableHeader = guideSheet.addRow(['Nama Kolom', 'Wajib', 'Keterangan', 'Contoh Pilihan Valid']);
  colTableHeader.eachCell((cell) => {
    cell.font = { bold: true };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF3F4F6' } };
  });

  spec.columns.forEach((column, idx) => {
    const opts = resolvedDropdowns[idx] ?? [];
    const previewOpts = opts.length > 10 ? `${opts.slice(0, 10).join(', ')} (+${opts.length - 10} lainnya)` : opts.join(', ');
    guideSheet.addRow([column.header, column.required ? 'Ya' : 'Opsional', column.description, previewOpts]);
  });

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
