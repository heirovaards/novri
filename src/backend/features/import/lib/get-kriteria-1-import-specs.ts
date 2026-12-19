import { and, eq, isNull, sql } from 'drizzle-orm';
import { jabatanFungsionalValues } from '@shared/constants/jabatan-fungsional-values';
import { pendidikanTerakhirValues } from '@shared/constants/pendidikan-terakhir-values';
import { spmiUnitLevelValues } from '@shared/constants/spmi-unit-level-values';
import type { ImportIssue } from '@shared/types/import-preview.type';
import { danaTable } from '../../../db/tables/dana.table';
import { danaTahunTable } from '../../../db/tables/dana-tahun.table';
import { ewmpTable } from '../../../db/tables/ewmp.table';
import { pimpinanUnitTable } from '../../../db/tables/pimpinan-unit.table';
import { spmiUnitTable } from '../../../db/tables/spmi-unit.table';
import { tendikKualifikasiTable } from '../../../db/tables/tendik-kualifikasi.table';
import { parseImportCells } from './parse-import-cells';
import { resolveImportYear } from './resolve-import-year';
import type { TableImportSpec } from './table-import-spec.type';

function matchEnumValue<T extends readonly string[]>(raw: string, values: T): T[number] | null {
  const lower = raw.trim().toLowerCase();
  if (!lower) return null;
  return values.find((item) => item.toLowerCase() === lower) ?? null;
}

function getSet(state: Record<string, unknown>, key: string): Set<string> {
  let set = state[key] as Set<string> | undefined;
  if (!set) {
    set = new Set<string>();
    state[key] = set;
  }
  return set;
}

function buildDanaSpec(params: {
  key: '1a2' | '1a3';
  kind: 'sumber' | 'penggunaan';
  refType: 'sumber_dana' | 'penggunaan_dana';
  tableCode: '1.A.2' | '1.A.3';
  sheetName: string;
  filename: string;
  categoryHeader: string;
  customHeader: string;
}): TableImportSpec {
  const { key, kind, refType, tableCode, sheetName, filename, categoryHeader, customHeader } = params;

  return {
    key,
    entityType: 'dana',
    requiresOpenPeriod: true,
    tableCodes: [tableCode],
    sheetName,
    filename,
    columns: [
      {
        header: categoryHeader,
        description: `Pilih kategori dari daftar referensi ${categoryHeader} atau kosongkan jika menggunakan ${customHeader}.`,
        dropdown: (ctx) => ctx.refOptions.byType[refType].map((item) => item.label),
        width: 34,
      },
      {
        header: customHeader,
        description: `Isi teks bebas hanya jika ${categoryHeader} kosong (kategori Lainnya).`,
        width: 30,
      },
      { header: 'TS-2 (Rp)', description: 'Nominal rupiah bilangan bulat (>= 0) untuk TS-2.', width: 20 },
      { header: 'TS-1 (Rp)', description: 'Nominal rupiah bilangan bulat (>= 0) untuk TS-1.', width: 20 },
      { header: 'TS (Rp)', description: 'Nominal rupiah bilangan bulat (>= 0) untuk TS.', width: 20 },
    ],
    sampleRows: (ctx) => {
      const firstRef = ctx.refOptions.byType[refType][0]?.label ?? '';
      return [
        [firstRef, firstRef ? '' : '[Kategori Dana 1]', 150000000, 175000000, 200000000],
        ['', '[Kategori Lainnya]', 25000000, 30000000, 35000000],
      ];
    },
    instructions: [
      `Isi tepat salah satu antara kolom "${categoryHeader}" (referensi) atau "${customHeader}" (Lainnya).`,
      'Masukkan nominal dana dalam satuan Rupiah penuh (bilangan bulat, mis. 150000000 untuk Rp 150 juta).',
      'Baris disimpan sebagai Draf; lampirkan berkas bukti sebelum mengajukan.',
    ],
    prepareValidation: async (dbClient, ctx) => {
      const existing = await dbClient
        .select({ kategoriId: danaTable.kategoriId, labelCustom: danaTable.labelCustom })
        .from(danaTable)
        .where(and(eq(danaTable.prodiId, ctx.prodiId), eq(danaTable.kind, kind), isNull(danaTable.deletedAt)));
      const existingKeys = new Set<string>();
      for (const row of existing) {
        if (row.kategoriId) existingKeys.add(`ref::${row.kategoriId}`);
        else if (row.labelCustom) existingKeys.add(`custom::${row.labelCustom.trim().toLowerCase()}`);
      }
      return { existingKeys, seenKeys: new Set<string>() };
    },
    validateRow: (raw, rowNumber, ctx, state) => {
      const issues: ImportIssue[] = [];
      const catLabel = parseImportCells.readCell(raw, categoryHeader);
      const customLabel = parseImportCells.readCell(raw, customHeader);

      let kategoriId: string | null = null;
      let labelCustom: string | null = null;

      if (catLabel && customLabel) {
        issues.push({
          column: customHeader,
          value: customLabel,
          message: `Isi salah satu saja: "${categoryHeader}" atau "${customHeader}".`,
        });
      } else if (!catLabel && !customLabel) {
        issues.push({
          column: categoryHeader,
          value: '',
          message: `Salah satu antara "${categoryHeader}" atau "${customHeader}" wajib diisi.`,
        });
      } else if (catLabel) {
        const option = ctx.refOptions.labelMapByType[refType].get(catLabel.toLowerCase());
        if (!option) {
          issues.push({ column: categoryHeader, value: catLabel, message: `${categoryHeader} tidak ditemukan pada daftar referensi.` });
        } else {
          kategoriId = option.id;
        }
      } else {
        labelCustom = customLabel;
      }

      const amountTs2 = parseImportCells.rupiah(raw, 'TS-2 (Rp)', issues);
      const amountTs1 = parseImportCells.rupiah(raw, 'TS-1 (Rp)', issues);
      const amountTs = parseImportCells.rupiah(raw, 'TS (Rp)', issues);

      if (issues.length > 0) return { row: rowNumber, outcome: 'error', issues };

      const uniqueKey = kategoriId ? `ref::${kategoriId}` : `custom::${labelCustom!.toLowerCase()}`;
      const seenKeys = getSet(state, 'seenKeys');
      if (seenKeys.has(uniqueKey)) {
        return {
          row: rowNumber,
          outcome: 'error',
          issues: [{ column: kategoriId ? categoryHeader : customHeader, value: catLabel || customLabel, message: 'Kategori dana duplikat di dalam berkas.' }],
        };
      }
      seenKeys.add(uniqueKey);

      const data = { kategoriId, labelCustom, amountTs2, amountTs1, amountTs };
      const existingKeys = (state.existingKeys as Set<string> | undefined) ?? new Set<string>();
      if (existingKeys.has(uniqueKey)) {
        return {
          row: rowNumber,
          outcome: 'duplicate',
          data,
          issues: [{ column: kategoriId ? categoryHeader : customHeader, value: catLabel || customLabel, message: 'Kategori dana sudah ada. Centang perbarui untuk menimpa nominal.' }],
        };
      }
      return { row: rowNumber, outcome: 'valid', data, issues: [] };
    },
    commitRow: async (tx, actor, row, ctx, updateExisting) => {
      const period = ctx.period!;
      const fields = row.result.data as {
        kategoriId: string | null;
        labelCustom: string | null;
        amountTs2: number | null;
        amountTs1: number | null;
        amountTs: number | null;
      };

      const existingQuery = fields.kategoriId
        ? and(eq(danaTable.prodiId, ctx.prodiId), eq(danaTable.kind, kind), eq(danaTable.kategoriId, fields.kategoriId), isNull(danaTable.deletedAt))
        : and(
            eq(danaTable.prodiId, ctx.prodiId),
            eq(danaTable.kind, kind),
            sql`lower(${danaTable.labelCustom}) = ${fields.labelCustom!.toLowerCase()}`,
            isNull(danaTable.deletedAt),
          );

      const [existing] = await tx
        .select({ id: danaTable.id, rowVersion: danaTable.rowVersion })
        .from(danaTable)
        .where(existingQuery)
        .limit(1);

      let danaId: string;
      let outcome: 'inserted' | 'updated';
      if (existing) {
        if (!updateExisting) return 'skipped';
        await tx
          .update(danaTable)
          .set({ status: 'draft', updatedBy: actor.id, updatedAt: new Date(), rowVersion: existing.rowVersion + 1 })
          .where(eq(danaTable.id, existing.id));
        danaId = existing.id;
        outcome = 'updated';
      } else {
        const [created] = await tx
          .insert(danaTable)
          .values({
            prodiId: ctx.prodiId,
            kind,
            kategoriId: fields.kategoriId,
            labelCustom: fields.labelCustom,
            status: 'draft',
            createdBy: actor.id,
            updatedBy: actor.id,
          })
          .returning({ id: danaTable.id });
        danaId = created!.id;
        outcome = 'inserted';
      }

      const yearPairs: Array<[string, number | null]> = [
        [period.ts2.id, fields.amountTs2],
        [period.ts1.id, fields.amountTs1],
        [period.ts.id, fields.amountTs],
      ];
      for (const [academicYearId, amountRp] of yearPairs) {
        if (amountRp === null) continue;
        await tx
          .insert(danaTahunTable)
          .values({ danaId, academicYearId, amountRp })
          .onConflictDoUpdate({
            target: [danaTahunTable.danaId, danaTahunTable.academicYearId],
            set: { amountRp },
          });
      }

      return outcome;
    },
  };
}

/**
 * Returns the 6 import specs for Kriteria 1 — Budaya Mutu (`1a1`, `1a2`, `1a3`, `1a4`, `1a5`, `1b`).
 */
export function getKriteria1ImportSpecs(): TableImportSpec[] {
  const spec1a1: TableImportSpec = {
    key: '1a1',
    entityType: 'pimpinan_unit',
    requiresOpenPeriod: true,
    tableCodes: ['1.A.1'],
    sheetName: 'Tabel 1.A.1',
    filename: 'Templat Impor Tabel 1.A.1 - Pimpinan Unit.xlsx',
    columns: [
      { header: 'Unit Kerja', required: true, description: 'Nama unit kerja di UPPS/PS (mis. Dekan, Kaprodi).', width: 28 },
      { header: 'NIDN Ketua (Opsional)', description: 'NIDN jika ketua terdaftar di Master Dosen (opsional).', width: 22 },
      { header: 'Nama Ketua', description: 'Nama lengkap pimpinan unit kerja.', width: 30 },
      { header: 'Periode Jabatan', description: 'Periode masa jabatan (mis. 2023–2027).', width: 20 },
      {
        header: 'Pendidikan Terakhir',
        description: 'S1, S2, S3, Sp-1, Sp-2, atau Profesi.',
        dropdown: [...pendidikanTerakhirValues],
        width: 20,
      },
      {
        header: 'Jabatan Fungsional',
        description: 'Tenaga Pengajar, Asisten Ahli, Lektor, Lektor Kepala, atau Guru Besar.',
        dropdown: [...jabatanFungsionalValues],
        width: 22,
      },
      { header: 'Tupoksi', description: 'Tugas pokok dan fungsi singkat unit kerja.', width: 44 },
    ],
    sampleRows: (ctx) => {
      const firstDosen = ctx.dosen.all[0];
      return [
        ['Program Studi Sistem Informasi', firstDosen?.nidn ?? '', firstDosen?.nama ?? '[Nama Kaprodi]', '2023–2027', 'S3', 'Lektor', 'Mengelola operasional dan penjaminan mutu program studi.'],
        ['Fakultas Biosains, Teknologi, dan Inovasi', '', '[Nama Dekan]', '2023–2027', 'S3', 'Lektor Kepala', 'Memimpin penyelenggaraan tridharma di tingkat UPPS.'],
      ];
    },
    instructions: ['Jika NIDN Ketua diisi dan ditemukan di Master Dosen, relasi dosen akan ditautkan otomatis.'],
    validateRow: (raw, rowNumber, ctx) => {
      const issues: ImportIssue[] = [];
      const unitKerja = parseImportCells.requiredText(raw, 'Unit Kerja', issues);
      const nidnKetua = parseImportCells.optionalText(raw, 'NIDN Ketua (Opsional)');
      let dosenId: string | null = null;
      if (nidnKetua) {
        const dosen = ctx.dosen.byNidn.get(nidnKetua);
        if (!dosen) {
          issues.push({ column: 'NIDN Ketua (Opsional)', value: nidnKetua, message: `NIDN "${nidnKetua}" tidak ditemukan pada Master Dosen.` });
        } else {
          dosenId = dosen.id;
        }
      }

      const namaKetua = parseImportCells.optionalText(raw, 'Nama Ketua');
      const periodeJabatan = parseImportCells.optionalText(raw, 'Periode Jabatan');
      const pendidikanRaw = parseImportCells.readCell(raw, 'Pendidikan Terakhir');
      const pendidikanTerakhir = pendidikanRaw ? matchEnumValue(pendidikanRaw, pendidikanTerakhirValues) : null;
      if (pendidikanRaw && !pendidikanTerakhir) {
        issues.push({ column: 'Pendidikan Terakhir', value: pendidikanRaw, message: 'Pendidikan Terakhir tidak valid.' });
      }
      const jabfungRaw = parseImportCells.readCell(raw, 'Jabatan Fungsional');
      const jabatanFungsional = jabfungRaw ? matchEnumValue(jabfungRaw, jabatanFungsionalValues) : null;
      if (jabfungRaw && !jabatanFungsional) {
        issues.push({ column: 'Jabatan Fungsional', value: jabfungRaw, message: 'Jabatan Fungsional tidak valid.' });
      }
      const tupoksi = parseImportCells.optionalText(raw, 'Tupoksi');

      if (issues.length > 0) return { row: rowNumber, outcome: 'error', issues };

      return {
        row: rowNumber,
        outcome: 'valid',
        data: { unitKerja, dosenId, namaKetua, periodeJabatan, pendidikanTerakhir, jabatanFungsional, tupoksi },
        issues: [],
      };
    },
    commitRow: async (tx, actor, row, ctx) => {
      const periodId = ctx.period!.id;
      const fields = row.result.data as {
        unitKerja: string;
        dosenId: string | null;
        namaKetua: string | null;
        periodeJabatan: string | null;
        pendidikanTerakhir: string | null;
        jabatanFungsional: string | null;
        tupoksi: string | null;
      };
      await tx.insert(pimpinanUnitTable).values({
        prodiId: ctx.prodiId,
        periodId,
        ...fields,
        status: 'draft',
        createdBy: actor.id,
        updatedBy: actor.id,
      });
      return 'inserted';
    },
  };

  const spec1a2 = buildDanaSpec({
    key: '1a2',
    kind: 'sumber',
    refType: 'sumber_dana',
    tableCode: '1.A.2',
    sheetName: 'Tabel 1.A.2',
    filename: 'Templat Impor Tabel 1.A.2 - Sumber Dana.xlsx',
    categoryHeader: 'Sumber Pendanaan',
    customHeader: 'Sumber Lainnya',
  });

  const spec1a3 = buildDanaSpec({
    key: '1a3',
    kind: 'penggunaan',
    refType: 'penggunaan_dana',
    tableCode: '1.A.3',
    sheetName: 'Tabel 1.A.3',
    filename: 'Templat Impor Tabel 1.A.3 - Penggunaan Dana.xlsx',
    categoryHeader: 'Penggunaan Dana',
    customHeader: 'Penggunaan Lainnya',
  });

  const spec1a4: TableImportSpec = {
    key: '1a4',
    entityType: 'ewmp',
    requiresOpenPeriod: true,
    tableCodes: ['1.A.4'],
    sheetName: 'Tabel 1.A.4',
    filename: 'Templat Impor Tabel 1.A.4 - EWMP.xlsx',
    columns: [
      {
        header: 'NIDN DTPR',
        required: true,
        description: 'NIDN dosen tetap penghitung rasio (harus terdaftar di Master Dosen).',
        dropdown: (ctx) => ctx.dosen.all.map((item) => item.nidn),
        width: 22,
      },
      {
        header: 'Tahun Akademik',
        description: 'TS atau format YYYY/YYYY untuk tahun TS (otomatis TS jika dikosongkan).',
        dropdown: (ctx) => (ctx.period ? ['TS', `${ctx.period.ts.startYear}/${ctx.period.ts.startYear + 1}`] : ['TS']),
        width: 18,
      },
      { header: 'SKS PS Sendiri', description: 'SKS pengajaran pada PS sendiri (desimal >= 0).', width: 16 },
      { header: 'SKS PS Lain PT Sendiri', description: 'SKS pengajaran pada PS lain di PT sendiri (desimal >= 0).', width: 22 },
      { header: 'SKS PT Lain', description: 'SKS pengajaran di PT lain (desimal >= 0).', width: 16 },
      { header: 'SKS Penelitian', description: 'SKS penelitian (desimal >= 0).', width: 16 },
      { header: 'SKS PkM', description: 'SKS pengabdian kepada masyarakat (desimal >= 0).', width: 14 },
      { header: 'SKS Manajemen PT Sendiri', description: 'SKS tugas tambahan/manajemen di PT sendiri (desimal >= 0).', width: 24 },
      { header: 'SKS Manajemen PT Lain', description: 'SKS tugas tambahan/manajemen di PT lain (desimal >= 0).', width: 22 },
    ],
    sampleRows: (ctx) => {
      const nidn1 = ctx.dosen.all[0]?.nidn ?? '198001012010121001';
      const nidn2 = ctx.dosen.all[1]?.nidn ?? '198002022010122002';
      return [
        [nidn1, 'TS', 6, 0, 0, 3, 2, 2, 0],
        [nidn2, 'TS', 8, 2, 0, 2, 1, 0, 0],
      ];
    },
    instructions: [
      'Tabel 1.A.4 khusus tahun TS; kolom Tahun Akademik boleh diisi "TS", format tahun akademik TS (mis. 2025/2026), atau dikosongkan.',
      'Total SKS dihitung otomatis oleh sistem.',
    ],
    prepareValidation: async (dbClient, ctx) => {
      if (!ctx.period) return { existingKeys: new Set<string>(), seenKeys: new Set<string>() };
      const existing = await dbClient
        .select({ dosenId: ewmpTable.dosenId, academicYearId: ewmpTable.academicYearId })
        .from(ewmpTable)
        .where(and(eq(ewmpTable.prodiId, ctx.prodiId), eq(ewmpTable.academicYearId, ctx.period.ts.id), isNull(ewmpTable.deletedAt)));
      return {
        existingKeys: new Set(existing.map((row) => `${row.dosenId}::${row.academicYearId}`)),
        seenKeys: new Set<string>(),
      };
    },
    validateRow: (raw, rowNumber, ctx, state) => {
      const issues: ImportIssue[] = [];
      const nidn = parseImportCells.requiredText(raw, 'NIDN DTPR', issues);
      const dosen = nidn ? ctx.dosen.byNidn.get(nidn) : undefined;
      if (nidn && !dosen) {
        issues.push({ column: 'NIDN DTPR', value: nidn, message: `NIDN "${nidn}" tidak ditemukan pada Master Dosen.` });
      }

      const yearRaw = parseImportCells.readCell(raw, 'Tahun Akademik');
      const resolvedYear = yearRaw ? (ctx.period ? resolveImportYear(yearRaw, ctx.period, 'ts') : null) : ctx.period?.ts ?? null;
      if (!resolvedYear) {
        issues.push({ column: 'Tahun Akademik', value: yearRaw, message: 'Tahun Akademik harus mengacu pada tahun TS periode aktif.' });
      }

      const sksPsSendiri = parseImportCells.nonNegDecimal(raw, 'SKS PS Sendiri', issues);
      const sksPsLainPtSendiri = parseImportCells.nonNegDecimal(raw, 'SKS PS Lain PT Sendiri', issues);
      const sksPtLain = parseImportCells.nonNegDecimal(raw, 'SKS PT Lain', issues);
      const sksPenelitian = parseImportCells.nonNegDecimal(raw, 'SKS Penelitian', issues);
      const sksPkm = parseImportCells.nonNegDecimal(raw, 'SKS PkM', issues);
      const sksManPtSendiri = parseImportCells.nonNegDecimal(raw, 'SKS Manajemen PT Sendiri', issues);
      const sksManPtLain = parseImportCells.nonNegDecimal(raw, 'SKS Manajemen PT Lain', issues);

      if (issues.length > 0 || !dosen || !resolvedYear) return { row: rowNumber, outcome: 'error', issues };

      const key = `${dosen.id}::${resolvedYear.id}`;
      const seenKeys = getSet(state, 'seenKeys');
      if (seenKeys.has(key)) {
        return { row: rowNumber, outcome: 'error', issues: [{ column: 'NIDN DTPR', value: nidn, message: 'NIDN duplikat di dalam berkas untuk TS.' }] };
      }
      seenKeys.add(key);

      const data = {
        dosenId: dosen.id,
        academicYearId: resolvedYear.id,
        sksPsSendiri,
        sksPsLainPtSendiri,
        sksPtLain,
        sksPenelitian,
        sksPkm,
        sksManPtSendiri,
        sksManPtLain,
      };
      const existingKeys = (state.existingKeys as Set<string> | undefined) ?? new Set<string>();
      if (existingKeys.has(key)) {
        return {
          row: rowNumber,
          outcome: 'duplicate',
          data,
          issues: [{ column: 'NIDN DTPR', value: nidn, message: 'Data EWMP dosen ini pada TS sudah ada. Centang perbarui untuk menimpa.' }],
        };
      }
      return { row: rowNumber, outcome: 'valid', data, issues: [] };
    },
    commitRow: async (tx, actor, row, ctx, updateExisting) => {
      const fields = row.result.data as {
        dosenId: string;
        academicYearId: string;
        sksPsSendiri: string | null;
        sksPsLainPtSendiri: string | null;
        sksPtLain: string | null;
        sksPenelitian: string | null;
        sksPkm: string | null;
        sksManPtSendiri: string | null;
        sksManPtLain: string | null;
      };

      const [existing] = await tx
        .select({ id: ewmpTable.id, rowVersion: ewmpTable.rowVersion })
        .from(ewmpTable)
        .where(and(eq(ewmpTable.dosenId, fields.dosenId), eq(ewmpTable.academicYearId, fields.academicYearId), isNull(ewmpTable.deletedAt)))
        .limit(1);

      if (existing) {
        if (!updateExisting) return 'skipped';
        await tx
          .update(ewmpTable)
          .set({
            ...fields,
            ownerDosenId: fields.dosenId,
            status: 'draft',
            updatedBy: actor.id,
            updatedAt: new Date(),
            rowVersion: existing.rowVersion + 1,
          })
          .where(eq(ewmpTable.id, existing.id));
        return 'updated';
      }

      await tx.insert(ewmpTable).values({
        prodiId: ctx.prodiId,
        ownerDosenId: fields.dosenId,
        ...fields,
        status: 'draft',
        createdBy: actor.id,
        updatedBy: actor.id,
      });
      return 'inserted';
    },
  };

  const spec1a5: TableImportSpec = {
    key: '1a5',
    entityType: 'tendik_kualifikasi',
    requiresOpenPeriod: true,
    tableCodes: ['1.A.5'],
    sheetName: 'Tabel 1.A.5',
    filename: 'Templat Impor Tabel 1.A.5 - Kualifikasi Tendik.xlsx',
    columns: [
      {
        header: 'Jenis Tenaga Kependidikan',
        required: true,
        description: 'Jenis tendik sesuai daftar referensi.',
        dropdown: (ctx) => ctx.refOptions.byType.jenis_tendik.map((item) => item.label),
        width: 30,
      },
      {
        header: 'Tahun Akademik',
        description: 'TS atau format YYYY/YYYY untuk tahun TS (otomatis TS jika dikosongkan).',
        dropdown: (ctx) => (ctx.period ? ['TS', `${ctx.period.ts.startYear}/${ctx.period.ts.startYear + 1}`] : ['TS']),
        width: 18,
      },
      { header: 'S3', description: 'Jumlah tendik berpendidikan S3 (>= 0).', width: 10 },
      { header: 'S2', description: 'Jumlah tendik berpendidikan S2 (>= 0).', width: 10 },
      { header: 'S1', description: 'Jumlah tendik berpendidikan S1 (>= 0).', width: 10 },
      { header: 'D4', description: 'Jumlah tendik berpendidikan D4 (>= 0).', width: 10 },
      { header: 'D3', description: 'Jumlah tendik berpendidikan D3 (>= 0).', width: 10 },
      { header: 'D2', description: 'Jumlah tendik berpendidikan D2 (>= 0).', width: 10 },
      { header: 'D1', description: 'Jumlah tendik berpendidikan D1 (>= 0).', width: 10 },
      { header: 'SMA/SMK/MA', description: 'Jumlah tendik berpendidikan SMA/SMK/MA (>= 0).', width: 14 },
      { header: 'Unit Kerja', description: 'Unit kerja tempat tendik bertugas.', width: 28 },
    ],
    sampleRows: (ctx) => {
      const jenis1 = ctx.refOptions.byType.jenis_tendik[0]?.label ?? 'Pustakawan';
      const jenis2 = ctx.refOptions.byType.jenis_tendik[1]?.label ?? 'Laboran/Teknisi/Analis/Operator/Programer';
      return [
        [jenis1, 'TS', 0, 1, 2, 0, 1, 0, 0, 0, 'Perpustakaan Pusat'],
        [jenis2, 'TS', 0, 0, 3, 1, 2, 0, 0, 1, 'Laboratorium Komputer FBTI'],
      ];
    },
    instructions: ['Tabel 1.A.5 khusus tahun TS; setiap Jenis Tenaga Kependidikan unik pada TS.'],
    prepareValidation: async (dbClient, ctx) => {
      if (!ctx.period) return { existingKeys: new Set<string>(), seenKeys: new Set<string>() };
      const existing = await dbClient
        .select({ jenisId: tendikKualifikasiTable.jenisId, academicYearId: tendikKualifikasiTable.academicYearId })
        .from(tendikKualifikasiTable)
        .where(and(eq(tendikKualifikasiTable.prodiId, ctx.prodiId), eq(tendikKualifikasiTable.academicYearId, ctx.period.ts.id), isNull(tendikKualifikasiTable.deletedAt)));
      return {
        existingKeys: new Set(existing.map((row) => `${row.jenisId}::${row.academicYearId}`)),
        seenKeys: new Set<string>(),
      };
    },
    validateRow: (raw, rowNumber, ctx, state) => {
      const issues: ImportIssue[] = [];
      const jenisLabel = parseImportCells.requiredText(raw, 'Jenis Tenaga Kependidikan', issues);
      const jenisOption = jenisLabel ? ctx.refOptions.labelMapByType.jenis_tendik.get(jenisLabel.toLowerCase()) : undefined;
      if (jenisLabel && !jenisOption) {
        issues.push({ column: 'Jenis Tenaga Kependidikan', value: jenisLabel, message: 'Jenis Tenaga Kependidikan tidak ditemukan pada daftar referensi.' });
      }

      const yearRaw = parseImportCells.readCell(raw, 'Tahun Akademik');
      const resolvedYear = yearRaw ? (ctx.period ? resolveImportYear(yearRaw, ctx.period, 'ts') : null) : ctx.period?.ts ?? null;
      if (!resolvedYear) {
        issues.push({ column: 'Tahun Akademik', value: yearRaw, message: 'Tahun Akademik harus mengacu pada tahun TS periode aktif.' });
      }

      const nS3 = parseImportCells.nonNegInt(raw, 'S3', issues);
      const nS2 = parseImportCells.nonNegInt(raw, 'S2', issues);
      const nS1 = parseImportCells.nonNegInt(raw, 'S1', issues);
      const nD4 = parseImportCells.nonNegInt(raw, 'D4', issues);
      const nD3 = parseImportCells.nonNegInt(raw, 'D3', issues);
      const nD2 = parseImportCells.nonNegInt(raw, 'D2', issues);
      const nD1 = parseImportCells.nonNegInt(raw, 'D1', issues);
      const nSma = parseImportCells.nonNegInt(raw, 'SMA/SMK/MA', issues);
      const unitKerja = parseImportCells.optionalText(raw, 'Unit Kerja');

      if (issues.length > 0 || !jenisOption || !resolvedYear) return { row: rowNumber, outcome: 'error', issues };

      const key = `${jenisOption.id}::${resolvedYear.id}`;
      const seenKeys = getSet(state, 'seenKeys');
      if (seenKeys.has(key)) {
        return { row: rowNumber, outcome: 'error', issues: [{ column: 'Jenis Tenaga Kependidikan', value: jenisLabel, message: 'Jenis Tendik duplikat di dalam berkas.' }] };
      }
      seenKeys.add(key);

      const data = { jenisId: jenisOption.id, academicYearId: resolvedYear.id, nS3, nS2, nS1, nD4, nD3, nD2, nD1, nSma, unitKerja };
      const existingKeys = (state.existingKeys as Set<string> | undefined) ?? new Set<string>();
      if (existingKeys.has(key)) {
        return {
          row: rowNumber,
          outcome: 'duplicate',
          data,
          issues: [{ column: 'Jenis Tenaga Kependidikan', value: jenisLabel, message: 'Data tendik jenis ini pada TS sudah ada. Centang perbarui untuk menimpa.' }],
        };
      }
      return { row: rowNumber, outcome: 'valid', data, issues: [] };
    },
    commitRow: async (tx, actor, row, ctx, updateExisting) => {
      const fields = row.result.data as {
        jenisId: string;
        academicYearId: string;
        nS3: number | null;
        nS2: number | null;
        nS1: number | null;
        nD4: number | null;
        nD3: number | null;
        nD2: number | null;
        nD1: number | null;
        nSma: number | null;
        unitKerja: string | null;
      };

      const [existing] = await tx
        .select({ id: tendikKualifikasiTable.id, rowVersion: tendikKualifikasiTable.rowVersion })
        .from(tendikKualifikasiTable)
        .where(
          and(
            eq(tendikKualifikasiTable.prodiId, ctx.prodiId),
            eq(tendikKualifikasiTable.academicYearId, fields.academicYearId),
            eq(tendikKualifikasiTable.jenisId, fields.jenisId),
            isNull(tendikKualifikasiTable.deletedAt),
          ),
        )
        .limit(1);

      if (existing) {
        if (!updateExisting) return 'skipped';
        await tx
          .update(tendikKualifikasiTable)
          .set({ ...fields, status: 'draft', updatedBy: actor.id, updatedAt: new Date(), rowVersion: existing.rowVersion + 1 })
          .where(eq(tendikKualifikasiTable.id, existing.id));
        return 'updated';
      }

      await tx.insert(tendikKualifikasiTable).values({
        prodiId: ctx.prodiId,
        ...fields,
        status: 'draft',
        createdBy: actor.id,
        updatedBy: actor.id,
      });
      return 'inserted';
    },
  };

  const spec1b: TableImportSpec = {
    key: '1b',
    entityType: 'spmi_unit',
    requiresOpenPeriod: true,
    tableCodes: ['1.B'],
    sheetName: 'Tabel 1.B',
    filename: 'Templat Impor Tabel 1.B - Unit SPMI.xlsx',
    columns: [
      { header: 'Unit SPMI', required: true, description: 'PT, UPPS, PS, atau Lainnya.', dropdown: [...spmiUnitLevelValues], width: 18 },
      { header: 'Unit SPMI Lainnya', description: 'Wajib diisi jika Unit SPMI bernilai "Lainnya".', width: 26 },
      { header: 'Nama Unit SPMI', description: 'Nama resmi unit penjaminan mutu internal.', width: 34 },
      { header: 'Jumlah Auditor', description: 'Total auditor mutu internal (>= 0).', width: 16 },
      { header: 'Certified', description: 'Jumlah auditor bersertifikat (>= 0).', width: 14 },
      { header: 'Non Certified', description: 'Jumlah auditor belum bersertifikat (>= 0).', width: 16 },
      { header: 'Frekuensi Audit per Tahun', description: 'Frekuensi pelaksanaan audit/monev per tahun (>= 0).', width: 24 },
    ],
    sampleRows: () => [
      ['PT', '', '[Nama Lembaga Penjaminan Mutu PT]', 12, 10, 2, 2],
      ['UPPS', '', '[Nama Gugus Kendali Mutu Fakultas]', 5, 4, 1, 2],
    ],
    instructions: [
      'Pastikan Jumlah Auditor = Certified + Non Certified agar lolos validasi saat diajukan.',
      'Dokumen SPMI, Bukti Certified Auditor, dan Laporan Audit diunggah melalui aplikasi setelah impor.',
    ],
    validateRow: (raw, rowNumber) => {
      const issues: ImportIssue[] = [];
      const levelRaw = parseImportCells.requiredText(raw, 'Unit SPMI', issues);
      const level = levelRaw ? matchEnumValue(levelRaw, spmiUnitLevelValues) : null;
      if (levelRaw && !level) {
        issues.push({ column: 'Unit SPMI', value: levelRaw, message: 'Unit SPMI harus PT, UPPS, PS, atau Lainnya.' });
      }
      const levelCustom = parseImportCells.optionalText(raw, 'Unit SPMI Lainnya');
      if (level === 'Lainnya' && !levelCustom) {
        issues.push({ column: 'Unit SPMI Lainnya', value: '', message: 'Unit SPMI Lainnya wajib diisi saat memilih "Lainnya".' });
      }
      if (level && level !== 'Lainnya' && levelCustom) {
        issues.push({ column: 'Unit SPMI Lainnya', value: levelCustom, message: 'Kosongkan Unit SPMI Lainnya jika memilih PT, UPPS, atau PS.' });
      }
      const nama = parseImportCells.optionalText(raw, 'Nama Unit SPMI');
      const jumlahAuditor = parseImportCells.nonNegInt(raw, 'Jumlah Auditor', issues, { max: 9999 });
      const certified = parseImportCells.nonNegInt(raw, 'Certified', issues, { max: 9999 });
      const nonCertified = parseImportCells.nonNegInt(raw, 'Non Certified', issues, { max: 9999 });
      const frekuensiPerTahun = parseImportCells.nonNegInt(raw, 'Frekuensi Audit per Tahun', issues, { max: 9999 });

      if (issues.length > 0 || !level) return { row: rowNumber, outcome: 'error', issues };

      return {
        row: rowNumber,
        outcome: 'valid',
        data: {
          level,
          levelCustom: level === 'Lainnya' ? levelCustom : null,
          nama,
          jumlahAuditor,
          certified,
          nonCertified,
          frekuensiPerTahun,
        },
        issues: [],
      };
    },
    commitRow: async (tx, actor, row, ctx) => {
      const periodId = ctx.period!.id;
      const fields = row.result.data as {
        level: string;
        levelCustom: string | null;
        nama: string | null;
        jumlahAuditor: number | null;
        certified: number | null;
        nonCertified: number | null;
        frekuensiPerTahun: number | null;
      };
      await tx.insert(spmiUnitTable).values({
        prodiId: ctx.prodiId,
        periodId,
        ...fields,
        status: 'draft',
        createdBy: actor.id,
        updatedBy: actor.id,
      });
      return 'inserted';
    },
  };

  return [spec1a1, spec1a2, spec1a3, spec1a4, spec1a5, spec1b];
}
