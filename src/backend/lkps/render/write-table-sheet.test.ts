import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import type { TableModel } from '@shared/types/table-model.type';
import { writeTableSheet } from './write-table-sheet';

function buildSyntheticModel(overrides: Partial<TableModel> = {}): TableModel {
  return {
    code: '3.A.2',
    title: 'Tabel 3.A.2 Penelitian DTPR, Hibah dan Pembiayaan Penelitian',
    preamble: [
      {
        label: 'Roadmap',
        cell: { v: 'roadmap.pdf', kind: 'evidence', evidence: [{ fileId: 'rm-1', name: 'roadmap.pdf' }] },
      },
    ],
    header: [
      [
        { label: 'No.', rowSpan: 2 },
        { label: 'Nama', rowSpan: 2 },
        { label: 'Metrik', colSpan: 4 },
        { label: 'Link Bukti', rowSpan: 2 },
      ],
      [{ label: 'Jumlah' }, { label: 'Dana (Rp Juta)' }, { label: 'Rasio' }, { label: 'Persen (%)' }],
    ],
    columnCount: 7,
    rows: [
      { variant: 'group', cells: [{ v: 'Kelompok A', kind: 'text', colSpan: 7 }] },
      {
        variant: 'data',
        cells: [
          { v: 1, kind: 'int', align: 'center' },
          { v: 'Dosen 1', kind: 'text' },
          { v: 3, kind: 'int' },
          { v: 25_500_000, kind: 'money_juta' },
          { v: 12.5, kind: 'dec' },
          { v: 85.4, kind: 'percent' },
          { v: 'bukti.pdf', kind: 'evidence', evidence: [{ fileId: 'ev-1', name: 'bukti.pdf' }] },
        ],
      },
      {
        variant: 'derived',
        cells: [
          { v: 'Subtotal', kind: 'text', colSpan: 2 },
          { v: 3, kind: 'int' },
          { v: 25_500_000, kind: 'money_juta' },
          { v: '√', kind: 'check' },
          { v: null, kind: 'percent' },
          { v: null, kind: 'evidence' },
        ],
      },
    ],
    footer: [
      {
        label: 'Jumlah',
        labelColSpan: 2,
        cells: [
          { v: 3, kind: 'int' },
          { v: 25_500_000, kind: 'money_juta' },
          { v: 12.5, kind: 'dec' },
          { v: 85.4, kind: 'percent' },
          { v: null, kind: 'text' },
        ],
      },
    ],
    notes: ['Catatan 1: contoh catatan.', 'Catatan 2: baris kedua.'],
    isNihil: false,
    status: 'incomplete',
    stats: { verified: 1, submitted: 2, draftOrReturned: 1, missingEvidence: 1, errors: 1, warnings: 0 },
    issues: [],
    ...overrides,
  };
}

describe('writeTableSheet', () => {
  it('writes title, red incomplete banner, preamble, merged headers, column numbers, typed numbers, footers and notes', async () => {
    const workbook = new ExcelJS.Workbook();
    const ws = workbook.addWorksheet('3.A.2');
    const model = buildSyntheticModel();

    writeTableSheet(ws, model, { evidenceMode: 'url', baseUrl: 'http://localhost:3000' });

    // Round-trip through xlsx buffer so ExcelJS merges/formats are verified as written to disk.
    const raw = await workbook.xlsx.writeBuffer();
    const reloaded = new ExcelJS.Workbook();
    await reloaded.xlsx.load(Buffer.from(raw) as unknown as Parameters<typeof reloaded.xlsx.load>[0]);
    const sheet = reloaded.getWorksheet('3.A.2')!;

    // Row 1: Title
    expect(sheet.getCell(1, 1).value).toBe(model.title);
    expect(sheet.getCell(1, 1).font?.bold).toBe(true);

    // Row 2: Incomplete banner (FR-13 AC5: submitted + draftOrReturned = 3, missingEvidence = 1)
    expect(sheet.getCell(2, 1).value).toBe('BELUM LENGKAP: 3 entri belum terverifikasi, 1 entri tanpa bukti');

    // Row 3: Preamble
    expect(sheet.getCell(3, 1).value).toBe('Roadmap');
    expect(sheet.getCell(3, 2).value).toEqual({
      text: 'roadmap.pdf',
      hyperlink: 'http://localhost:3000/api/files/rm-1',
    });

    // Rows 4-5: Header + merges
    expect(sheet.getCell(4, 1).value).toBe('No.');
    expect(sheet.getCell(4, 3).value).toBe('Metrik');
    expect(sheet.getCell(5, 3).value).toBe('Jumlah');
    expect(sheet.getCell(5, 6).value).toBe('Persen (%)');
    expect(sheet.getCell(4, 7).value).toBe('Link Bukti');

    // Row 6: Column-number row
    expect(sheet.getCell(6, 1).value).toBe('(1)');
    expect(sheet.getCell(6, 7).value).toBe('(7)');

    // Row 7: Group row
    expect(sheet.getCell(7, 1).value).toBe('Kelompok A');
    expect(sheet.getCell(7, 1).font?.bold).toBe(true);

    // Row 8: Data row — numeric values are numbers, money_juta divided by 1,000,000
    expect(sheet.getCell(8, 1).value).toBe(1);
    expect(sheet.getCell(8, 3).value).toBe(3);
    expect(sheet.getCell(8, 3).numFmt).toBe('0');
    expect(sheet.getCell(8, 4).value).toBe(25.5);
    expect(sheet.getCell(8, 4).numFmt).toBe('#,##0.00');
    expect(sheet.getCell(8, 5).value).toBe(12.5);
    expect(sheet.getCell(8, 5).numFmt).toBe('0.00');
    expect(sheet.getCell(8, 6).value).toBe(85.4);
    expect(sheet.getCell(8, 6).numFmt).toBe('0.0');
    expect(sheet.getCell(8, 7).value).toEqual({
      text: 'bukti.pdf',
      hyperlink: 'http://localhost:3000/api/files/ev-1',
    });

    // Row 9: Derived row — italic + check symbol
    expect(sheet.getCell(9, 1).font?.italic).toBe(true);
    expect(sheet.getCell(9, 5).value).toBe('√');
    expect(sheet.getCell(9, 6).value).toBeNull();

    // Row 10: Footer — computed values, no formulas
    expect(sheet.getCell(10, 1).value).toBe('Jumlah');
    expect(sheet.getCell(10, 1).font?.bold).toBe(true);
    expect(sheet.getCell(10, 4).value).toBe(25.5);
    expect(sheet.getCell(10, 4).formula).toBeUndefined();

    // Row 11: blank separator, Rows 12-13: notes
    expect(sheet.getCell(11, 1).value).toBeNull();
    expect(sheet.getCell(12, 1).value).toBe('Catatan 1: contoh catatan.');
    expect(sheet.getCell(13, 1).value).toBe('Catatan 2: baris kedua.');
  });

  it('omits the red banner for complete tables and skips column numbers for Table 6', () => {
    const workbook = new ExcelJS.Workbook();
    const wsComplete = workbook.addWorksheet('1.A.4');
    writeTableSheet(wsComplete, buildSyntheticModel({ code: '1.A.4', status: 'complete', preamble: undefined }));
    expect(wsComplete.getCell(2, 1).value).toBe('No.');

    const wsTable6 = workbook.addWorksheet('6');
    writeTableSheet(
      wsTable6,
      buildSyntheticModel({
        code: '6',
        title: 'Tabel 6 Kesesuaian Visi, Misi',
        status: 'complete',
        preamble: undefined,
        header: [],
        columnCount: 3,
        rows: [
          { variant: 'subheader', cells: [{ v: 'Visi PT' }, { v: 'Visi UPPS' }, { v: 'Visi Keilmuan PS' }] },
          { variant: 'data', cells: [{ v: 'V1' }, { v: 'V2' }, { v: 'V3' }] },
        ],
        footer: [],
        notes: [],
      }),
    );
    expect(wsTable6.getCell(1, 1).value).toBe('Tabel 6 Kesesuaian Visi, Misi');
    expect(wsTable6.getCell(2, 1).value).toBe('Visi PT');
    expect(wsTable6.getCell(3, 1).value).toBe('V1');
  });

  it('handles body rowSpan cells (such as Table 2.B.3 CPL rows) without overwriting occupied columns', () => {
    const workbook = new ExcelJS.Workbook();
    const ws = workbook.addWorksheet('2.B.3');
    writeTableSheet(
      ws,
      buildSyntheticModel({
        code: '2.B.3',
        status: 'complete',
        preamble: undefined,
        header: [[{ label: 'CPL' }, { label: 'CPMK' }, { label: 'Smt 1' }]],
        columnCount: 3,
        rows: [
          {
            variant: 'data',
            cells: [
              { v: 'CPL-1', rowSpan: 2 },
              { v: 'CPMK-1', kind: 'text' },
              { v: 'MK01', kind: 'text' },
            ],
          },
          {
            variant: 'data',
            cells: [
              { v: 'CPMK-2', kind: 'text' },
              { v: 'MK02', kind: 'text' },
            ],
          },
        ],
        footer: [],
        notes: [],
      }),
    );

    // Row 1 title, Row 2 header, Row 3 col numbers, Row 4 CPL-1/CPMK-1/MK01, Row 5 (merged)/CPMK-2/MK02
    expect(ws.getCell(4, 1).value).toBe('CPL-1');
    expect(ws.getCell(4, 2).value).toBe('CPMK-1');
    expect(ws.getCell(5, 2).value).toBe('CPMK-2');
    expect(ws.getCell(5, 3).value).toBe('MK02');
  });
});
