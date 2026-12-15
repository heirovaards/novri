import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { refOptionTypeLabels, type RefOptionType } from '@shared/constants/ref-option-type-labels';
import { tableImportCatalog } from '@shared/constants/table-import-catalog';
import { buildTableImportTemplate } from './build-table-import-template';
import { readImportWorkbook } from './read-import-workbook';
import { tableImportRegistry } from './table-import-registry';
import type { TableImportContext, TableImportRefOption, TableImportSpec } from './table-import-spec.type';

function makeContext(overrides?: Partial<TableImportContext>): TableImportContext {
  const byType = {} as Record<RefOptionType, TableImportRefOption[]>;
  const labelMapByType = {} as Record<RefOptionType, Map<string, TableImportRefOption>>;
  for (const type of Object.keys(refOptionTypeLabels) as RefOptionType[]) {
    const opt = { id: `ref-${type}-1`, label: `Opsi ${type} 1` };
    byType[type] = [opt];
    labelMapByType[type] = new Map([[opt.label.toLowerCase(), opt]]);
  }

  return {
    prodiId: '00000000-0000-4000-8000-000000000010',
    period: {
      id: '00000000-0000-4000-8000-000000000001',
      status: 'open',
      instrumentVersion: 'lam-infokom-aps-2.1',
      createdAt: new Date('2026-01-01T00:00:00Z'),
      lockedAt: null,
      ts3: { id: 'y-2022', label: 'TS-3', startYear: 2022 },
      ts2: { id: 'y-2023', label: 'TS-2', startYear: 2023 },
      ts1: { id: 'y-2024', label: 'TS-1', startYear: 2024 },
      ts: { id: 'y-2025', label: 'TS', startYear: 2025 },
    },
    academicYears: {
      all: [
        { id: 'y-2022', startYear: 2022, label: '2022/2023' },
        { id: 'y-2023', startYear: 2023, label: '2023/2024' },
        { id: 'y-2024', startYear: 2024, label: '2024/2025' },
        { id: 'y-2025', startYear: 2025, label: '2025/2026' },
      ],
      byLabel: new Map([['2025/2026', { id: 'y-2025', startYear: 2025, label: '2025/2026' }]]),
      byStartYear: new Map([[2025, { id: 'y-2025', startYear: 2025, label: '2025/2026' }]]),
    },
    refOptions: { byType, labelMapByType },
    dosen: {
      all: [
        { id: 'd-1', nidn: '198001012010121001', nama: '[Nama Dosen 1]', isDtprTs: true },
        { id: 'd-2', nidn: '198002022010122002', nama: '[Nama Dosen 2]', isDtprTs: true },
      ],
      byNidn: new Map([
        ['198001012010121001', { id: 'd-1', nidn: '198001012010121001', nama: '[Nama Dosen 1]', isDtprTs: true }],
        ['198002022010122002', { id: 'd-2', nidn: '198002022010122002', nama: '[Nama Dosen 2]', isDtprTs: true }],
      ]),
      byNama: new Map(),
    },
    mahasiswa: { all: [], byNim: new Map() },
    mitra: { all: [], byNama: new Map() },
    mataKuliah: {
      all: [{ id: 'mk-1', kode: 'SI101', nama: 'Pengantar SI', sks: 3, semester: 1 }],
      byKode: new Map([['si101', { id: 'mk-1', kode: 'SI101', nama: 'Pengantar SI', sks: 3, semester: 1 }]]),
    },
    profilLulusan: {
      all: [{ id: 'pl-1', kode: 'PL-01', deskripsi: 'Analis Sistem' }],
      byKode: new Map([['pl-01', { id: 'pl-1', kode: 'PL-01', deskripsi: 'Analis Sistem' }]]),
    },
    cpl: {
      all: [{ id: 'cpl-1', kode: 'CPL-01', deskripsi: 'Mampu menganalisis' }],
      byKode: new Map([['cpl-01', { id: 'cpl-1', kode: 'CPL-01', deskripsi: 'Mampu menganalisis' }]]),
    },
    cpmk: {
      all: [{ id: 'cpmk-1', cplId: 'cpl-1', cplKode: 'CPL-01', kode: 'CPMK-01.1', deskripsi: 'Memahami' }],
      byKode: new Map([['cpmk-01.1', [{ id: 'cpmk-1', cplId: 'cpl-1', cplKode: 'CPL-01', kode: 'CPMK-01.1', deskripsi: 'Memahami' }]]]),
      byCplAndKode: new Map([['cpl-01::cpmk-01.1', { id: 'cpmk-1', cplId: 'cpl-1', cplKode: 'CPL-01', kode: 'CPMK-01.1', deskripsi: 'Memahami' }]]),
    },
    tridharma: { all: [], byKindAndJudul: new Map() },
    ...overrides,
  };
}

describe('buildTableImportTemplate', () => {
  const allSpecs = [...tableImportRegistry.values()];

  it('registers every single one of the 41 tables in tableImportCatalog', () => {
    expect(tableImportCatalog).toHaveLength(41);
    expect(allSpecs).toHaveLength(41);
    expect([...tableImportRegistry.keys()].sort()).toEqual(tableImportCatalog.map((item) => item.key).sort());
  });

  it('generates a valid readable workbook with headers, sample rows, and Petunjuk sheet for every spec', async () => {
    const ctx = makeContext();

    for (const spec of allSpecs) {
      const buffer = await buildTableImportTemplate(spec, ctx);
      expect(buffer.byteLength, `template ${spec.key} should be non-empty`).toBeGreaterThan(1000);

      const { headers, rows } = await readImportWorkbook(buffer);
      expect(headers, `headers mismatch for ${spec.key}`).toEqual(spec.columns.map((col) => col.header));
      expect(rows.length, `sample rows for ${spec.key}`).toBeGreaterThanOrEqual(1);

      if (!spec.buildTemplate) {
        const wb = new ExcelJS.Workbook();
        await wb.xlsx.load(buffer as unknown as Parameters<typeof wb.xlsx.load>[0]);
        expect(wb.getWorksheet('Petunjuk'), `Petunjuk sheet missing for ${spec.key}`).toBeDefined();
      }
    }
  });

  it('moves long or comma-containing dropdown lists to hidden _Referensi worksheet', async () => {
    const longOptions = Array.from({ length: 25 }, (_, i) => `Kategori Panjang Nomor ${i + 1}, Dengan Koma`);
    const spec: TableImportSpec = {
      key: 'test-overflow',
      entityType: 'test',
      requiresOpenPeriod: false,
      sheetName: 'Test Overflow',
      filename: 'Test.xlsx',
      columns: [
        { header: 'Pendek', required: true, description: 'Inline list.', dropdown: ['A', 'B'] },
        { header: 'Panjang', required: true, description: 'Overflow list.', dropdown: longOptions },
      ],
      sampleRows: () => [['A', longOptions[0]!]],
      instructions: [],
      validateRow: () => ({ row: 2, outcome: 'valid', issues: [] }),
      commitRow: async () => 'inserted',
    };

    const buffer = await buildTableImportTemplate(spec, makeContext());
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer as unknown as Parameters<typeof wb.xlsx.load>[0]);

    const dataSheet = wb.getWorksheet('Test Overflow')!;
    const refSheet = wb.getWorksheet('_Referensi');
    expect(refSheet).toBeDefined();
    expect(refSheet?.state).toBe('veryHidden');
    expect(dataSheet.getCell('A2').dataValidation?.formulae?.[0]).toBe('"A,B"');
    expect(dataSheet.getCell('B2').dataValidation?.formulae?.[0]).toBe('_Referensi!$A$1:$A$25');
  });

  it('unwraps Date, hyperlink, and formula cells in readImportWorkbook', async () => {
    const wb = new ExcelJS.Workbook();
    const sheet = wb.addWorksheet('Data');
    sheet.addRow(['Tanggal', 'Website', 'Jumlah']);
    const row = sheet.addRow([new Date('2025-08-15T00:00:00Z'), { text: 'https://atmajaya.ac.id', hyperlink: 'https://atmajaya.ac.id' }, { formula: '1+2', result: 3 }]);
    row.commit();
    const buffer = Buffer.from(await wb.xlsx.writeBuffer());

    const { rows } = await readImportWorkbook(buffer);
    expect(rows).toEqual([{ Tanggal: '2025-08-15', Website: 'https://atmajaya.ac.id', Jumlah: '3' }]);
  });
});
