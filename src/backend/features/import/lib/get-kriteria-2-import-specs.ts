import { and, eq, isNull, sql } from 'drizzle-orm';
import { asalMahasiswaValues, type AsalMahasiswa } from '@shared/constants/asal-mahasiswa-values';
import { kemampuanLulusanOptions } from '@shared/constants/kemampuan-lulusan-options';
import type { ImportIssue } from '@shared/types/import-preview.type';
import { cplPlTable } from '../../../db/tables/cpl-pl.table';
import { cpmkMkTable } from '../../../db/tables/cpmk-mk.table';
import { fleksibilitasTable } from '../../../db/tables/fleksibilitas.table';
import { fleksibilitasTahunTable } from '../../../db/tables/fleksibilitas-tahun.table';
import { kepuasanItemTable } from '../../../db/tables/kepuasan-item.table';
import { kepuasanSurveyTable } from '../../../db/tables/kepuasan-survey.table';
import { lulusanTable } from '../../../db/tables/lulusan.table';
import { mhsAsalTable } from '../../../db/tables/mhs-asal.table';
import { mhsAsalTahunTable } from '../../../db/tables/mhs-asal-tahun.table';
import { mhsDataTable } from '../../../db/tables/mhs-data.table';
import { mhsKondisiTable } from '../../../db/tables/mhs-kondisi.table';
import { mkPlTable } from '../../../db/tables/mk-pl.table';
import { rekognisiTable } from '../../../db/tables/rekognisi.table';
import { rekognisiTahunTable } from '../../../db/tables/rekognisi-tahun.table';
import { touchKurikulumPemetaan } from '../../kriteria-2/lib/touch-kurikulum-pemetaan';
import { parseImportCells } from './parse-import-cells';
import { resolveImportYear } from './resolve-import-year';
import type { TableImportContext, TableImportSpec } from './table-import-spec.type';

function getSet(state: Record<string, unknown>, key: string): Set<string> {
  let set = state[key] as Set<string> | undefined;
  if (!set) {
    set = new Set<string>();
    state[key] = set;
  }
  return set;
}

function yearDropdown(ctx: TableImportContext, range: 'ts' | 'ts2_ts' | 'ts3_ts'): string[] {
  const labels = range === 'ts' ? ['TS'] : range === 'ts2_ts' ? ['TS-2', 'TS-1', 'TS'] : ['TS-3', 'TS-2', 'TS-1', 'TS'];
  if (!ctx.period) return labels;
  const years =
    range === 'ts'
      ? [ctx.period.ts]
      : range === 'ts2_ts'
        ? [ctx.period.ts2, ctx.period.ts1, ctx.period.ts]
        : [ctx.period.ts3, ctx.period.ts2, ctx.period.ts1, ctx.period.ts];
  return [...labels, ...years.map((y) => `${y.startYear}/${y.startYear + 1}`)];
}

function matchAsalMahasiswa(raw: string): AsalMahasiswa | null {
  const lower = raw.trim().toLowerCase();
  if (!lower) return null;
  const match = asalMahasiswaValues.find((item) => item.value === lower || item.label.toLowerCase() === lower);
  return match?.value ?? null;
}

function matchKemampuan(raw: string): (typeof kemampuanLulusanOptions)[number] | null {
  const lower = raw.trim().toLowerCase();
  if (!lower) return null;
  return kemampuanLulusanOptions.find((item) => item.toLowerCase() === lower) ?? null;
}

/**
 * Returns all 11 import specs for Kriteria 2 — Relevansi Pendidikan
 * (`2a1`, `2a2`, `2a3`, `2b1`, `2b2`, `2b3`, `2b4`, `2b5`, `2b6`, `2c`, `2d`).
 */
export function getKriteria2ImportSpecs(): TableImportSpec[] {
  const spec2a1: TableImportSpec = {
    key: '2a1',
    entityType: 'mhs_data',
    requiresOpenPeriod: true,
    tableCodes: ['2.A.1'],
    sheetName: 'Tabel 2.A.1',
    filename: 'Templat Impor Tabel 2.A.1 - Data Mahasiswa.xlsx',
    columns: [
      {
        header: 'Tahun Akademik',
        required: true,
        description: 'TS-3, TS-2, TS-1, TS, atau tahun akademik eksplisit (mis. 2025/2026).',
        dropdown: (ctx) => yearDropdown(ctx, 'ts3_ts'),
        width: 20,
      },
      { header: 'Daya Tampung', description: 'Daya tampung mahasiswa baru (>= 0).', width: 16 },
      { header: 'Pendaftar', description: 'Jumlah total pendaftar (>= 0).', width: 14 },
      { header: 'Pendaftar Afirmasi', description: 'Jumlah pendaftar jalur afirmasi (>= 0).', width: 18 },
      { header: 'Pendaftar Kebutuhan Khusus', description: 'Jumlah pendaftar berkebutuhan khusus (>= 0).', width: 26 },
      { header: 'Baru Reguler Diterima', description: 'Mahasiswa baru reguler diterima (>= 0).', width: 22 },
      { header: 'Baru Reguler Afirmasi', description: 'Mahasiswa baru reguler afirmasi (>= 0).', width: 22 },
      { header: 'Baru Reguler Kebutuhan Khusus', description: 'Mahasiswa baru reguler berkebutuhan khusus (>= 0).', width: 28 },
      { header: 'Baru RPL Diterima', description: 'Mahasiswa baru RPL diterima (>= 0).', width: 18 },
      { header: 'Baru RPL Afirmasi', description: 'Mahasiswa baru RPL afirmasi (>= 0).', width: 18 },
      { header: 'Baru RPL Kebutuhan Khusus', description: 'Mahasiswa baru RPL berkebutuhan khusus (>= 0).', width: 26 },
      { header: 'Aktif Reguler Diterima', description: 'Mahasiswa aktif reguler (>= 0).', width: 22 },
      { header: 'Aktif Reguler Afirmasi', description: 'Mahasiswa aktif reguler afirmasi (>= 0).', width: 22 },
      { header: 'Aktif Reguler Kebutuhan Khusus', description: 'Mahasiswa aktif reguler berkebutuhan khusus (>= 0).', width: 28 },
      { header: 'Aktif RPL Diterima', description: 'Mahasiswa aktif RPL (>= 0).', width: 18 },
      { header: 'Aktif RPL Afirmasi', description: 'Mahasiswa aktif RPL afirmasi (>= 0).', width: 18 },
      { header: 'Aktif RPL Kebutuhan Khusus', description: 'Mahasiswa aktif RPL berkebutuhan khusus (>= 0).', width: 26 },
    ],
    sampleRows: () => [
      ['TS-1', 120, 310, 12, 2, 95, 8, 1, 5, 0, 0, 340, 18, 2, 12, 0, 0],
      ['TS', 120, 340, 15, 2, 100, 10, 1, 6, 0, 0, 360, 20, 2, 14, 0, 0],
    ],
    instructions: ['Total Mahasiswa Baru dan Total Mahasiswa Aktif dihitung otomatis oleh sistem.'],
    prepareValidation: async (dbClient, ctx) => {
      const existing = await dbClient
        .select({ academicYearId: mhsDataTable.academicYearId })
        .from(mhsDataTable)
        .where(and(eq(mhsDataTable.prodiId, ctx.prodiId), isNull(mhsDataTable.deletedAt)));
      return {
        existingYearIds: new Set(existing.map((row) => row.academicYearId)),
        seenYearIds: new Set<string>(),
      };
    },
    validateRow: (raw, rowNumber, ctx, state) => {
      const issues: ImportIssue[] = [];
      const yearRaw = parseImportCells.requiredText(raw, 'Tahun Akademik', issues);
      const resolvedYear = yearRaw && ctx.period ? resolveImportYear(yearRaw, ctx.period, 'ts3_ts') : null;
      if (yearRaw && !resolvedYear) {
        issues.push({ column: 'Tahun Akademik', value: yearRaw, message: 'Tahun Akademik harus dalam rentang TS-3 s.d. TS.' });
      }

      const data = {
        academicYearId: resolvedYear?.id ?? '',
        dayaTampung: parseImportCells.nonNegInt(raw, 'Daya Tampung', issues),
        pendaftar: parseImportCells.nonNegInt(raw, 'Pendaftar', issues),
        pendaftarAfirmasi: parseImportCells.nonNegInt(raw, 'Pendaftar Afirmasi', issues),
        pendaftarKk: parseImportCells.nonNegInt(raw, 'Pendaftar Kebutuhan Khusus', issues),
        baruRegDiterima: parseImportCells.nonNegInt(raw, 'Baru Reguler Diterima', issues),
        baruRegAfirmasi: parseImportCells.nonNegInt(raw, 'Baru Reguler Afirmasi', issues),
        baruRegKk: parseImportCells.nonNegInt(raw, 'Baru Reguler Kebutuhan Khusus', issues),
        baruRplDiterima: parseImportCells.nonNegInt(raw, 'Baru RPL Diterima', issues),
        baruRplAfirmasi: parseImportCells.nonNegInt(raw, 'Baru RPL Afirmasi', issues),
        baruRplKk: parseImportCells.nonNegInt(raw, 'Baru RPL Kebutuhan Khusus', issues),
        aktifRegDiterima: parseImportCells.nonNegInt(raw, 'Aktif Reguler Diterima', issues),
        aktifRegAfirmasi: parseImportCells.nonNegInt(raw, 'Aktif Reguler Afirmasi', issues),
        aktifRegKk: parseImportCells.nonNegInt(raw, 'Aktif Reguler Kebutuhan Khusus', issues),
        aktifRplDiterima: parseImportCells.nonNegInt(raw, 'Aktif RPL Diterima', issues),
        aktifRplAfirmasi: parseImportCells.nonNegInt(raw, 'Aktif RPL Afirmasi', issues),
        aktifRplKk: parseImportCells.nonNegInt(raw, 'Aktif RPL Kebutuhan Khusus', issues),
      };

      if (issues.length > 0 || !resolvedYear) return { row: rowNumber, outcome: 'error', issues };

      const seenYearIds = getSet(state, 'seenYearIds');
      if (seenYearIds.has(resolvedYear.id)) {
        return { row: rowNumber, outcome: 'error', issues: [{ column: 'Tahun Akademik', value: yearRaw, message: 'Tahun Akademik duplikat di dalam berkas.' }] };
      }
      seenYearIds.add(resolvedYear.id);

      const existingYearIds = (state.existingYearIds as Set<string> | undefined) ?? new Set<string>();
      if (existingYearIds.has(resolvedYear.id)) {
        return {
          row: rowNumber,
          outcome: 'duplicate',
          data,
          issues: [{ column: 'Tahun Akademik', value: yearRaw, message: 'Data Mahasiswa untuk tahun ini sudah ada. Centang perbarui untuk menimpa.' }],
        };
      }
      return { row: rowNumber, outcome: 'valid', data, issues: [] };
    },
    commitRow: async (tx, actor, row, ctx, updateExisting) => {
      const fields = row.result.data as Record<string, unknown> & { academicYearId: string };
      const [existing] = await tx
        .select({ id: mhsDataTable.id, rowVersion: mhsDataTable.rowVersion })
        .from(mhsDataTable)
        .where(and(eq(mhsDataTable.prodiId, ctx.prodiId), eq(mhsDataTable.academicYearId, fields.academicYearId), isNull(mhsDataTable.deletedAt)))
        .limit(1);

      if (existing) {
        if (!updateExisting) return 'skipped';
        await tx
          .update(mhsDataTable)
          .set({ ...fields, status: 'draft', updatedBy: actor.id, updatedAt: new Date(), rowVersion: existing.rowVersion + 1 })
          .where(eq(mhsDataTable.id, existing.id));
        return 'updated';
      }

      await tx.insert(mhsDataTable).values({
        prodiId: ctx.prodiId,
        ...fields,
        status: 'draft',
        createdBy: actor.id,
        updatedBy: actor.id,
      });
      return 'inserted';
    },
  };

  const spec2a2: TableImportSpec = {
    key: '2a2',
    entityType: 'mhs_asal',
    requiresOpenPeriod: true,
    tableCodes: ['2.A.2'],
    sheetName: 'Tabel 2.A.2',
    filename: 'Templat Impor Tabel 2.A.2 - Asal Mahasiswa.xlsx',
    columns: [
      {
        header: 'Asal Mahasiswa',
        required: true,
        description: 'Kategori asal mahasiswa sesuai instrumen.',
        dropdown: asalMahasiswaValues.map((item) => item.label),
        width: 30,
      },
      { header: 'Rincian', description: 'Nama kota/provinsi/negara atau keterangan tambahan (opsional).', width: 28 },
      { header: 'Jumlah TS-2', description: 'Jumlah mahasiswa pada TS-2 (>= 0).', width: 14 },
      { header: 'Jumlah TS-1', description: 'Jumlah mahasiswa pada TS-1 (>= 0).', width: 14 },
      { header: 'Jumlah TS', description: 'Jumlah mahasiswa pada TS (>= 0).', width: 14 },
    ],
    sampleRows: () => [
      ['Kota/Kab sama dengan PS', 'DKI Jakarta', 45, 50, 52],
      ['Provinsi Lain', 'Jawa Barat', 20, 22, 25],
    ],
    instructions: ['Kombinasi Asal Mahasiswa + Rincian bersifat unik dalam satu program studi.'],
    prepareValidation: async (dbClient, ctx) => {
      const existing = await dbClient
        .select({ kategori: mhsAsalTable.kategori, rincian: mhsAsalTable.rincian })
        .from(mhsAsalTable)
        .where(and(eq(mhsAsalTable.prodiId, ctx.prodiId), isNull(mhsAsalTable.deletedAt)));
      return {
        existingKeys: new Set(existing.map((row) => `${row.kategori}::${(row.rincian ?? '').trim().toLowerCase()}`)),
        seenKeys: new Set<string>(),
      };
    },
    validateRow: (raw, rowNumber, _ctx, state) => {
      const issues: ImportIssue[] = [];
      const kategoriRaw = parseImportCells.requiredText(raw, 'Asal Mahasiswa', issues);
      const kategori = kategoriRaw ? matchAsalMahasiswa(kategoriRaw) : null;
      if (kategoriRaw && !kategori) {
        issues.push({ column: 'Asal Mahasiswa', value: kategoriRaw, message: 'Kategori Asal Mahasiswa tidak valid.' });
      }
      const rincian = parseImportCells.optionalText(raw, 'Rincian');
      const jumlahTs2 = parseImportCells.nonNegInt(raw, 'Jumlah TS-2', issues);
      const jumlahTs1 = parseImportCells.nonNegInt(raw, 'Jumlah TS-1', issues);
      const jumlahTs = parseImportCells.nonNegInt(raw, 'Jumlah TS', issues);

      if (issues.length > 0 || !kategori) return { row: rowNumber, outcome: 'error', issues };

      const key = `${kategori}::${(rincian ?? '').toLowerCase()}`;
      const seenKeys = getSet(state, 'seenKeys');
      if (seenKeys.has(key)) {
        return { row: rowNumber, outcome: 'error', issues: [{ column: 'Asal Mahasiswa', value: kategoriRaw, message: 'Kombinasi Asal Mahasiswa + Rincian duplikat di berkas.' }] };
      }
      seenKeys.add(key);

      const data = { kategori, rincian, jumlahTs2, jumlahTs1, jumlahTs };
      const existingKeys = (state.existingKeys as Set<string> | undefined) ?? new Set<string>();
      if (existingKeys.has(key)) {
        return {
          row: rowNumber,
          outcome: 'duplicate',
          data,
          issues: [{ column: 'Asal Mahasiswa', value: kategoriRaw, message: 'Data asal mahasiswa ini sudah ada. Centang perbarui untuk menimpa.' }],
        };
      }
      return { row: rowNumber, outcome: 'valid', data, issues: [] };
    },
    commitRow: async (tx, actor, row, ctx, updateExisting) => {
      const period = ctx.period!;
      const fields = row.result.data as {
        kategori: AsalMahasiswa;
        rincian: string | null;
        jumlahTs2: number | null;
        jumlahTs1: number | null;
        jumlahTs: number | null;
      };
      const [existing] = await tx
        .select({ id: mhsAsalTable.id, rowVersion: mhsAsalTable.rowVersion })
        .from(mhsAsalTable)
        .where(
          and(
            eq(mhsAsalTable.prodiId, ctx.prodiId),
            eq(mhsAsalTable.kategori, fields.kategori),
            sql`lower(coalesce(${mhsAsalTable.rincian}, '')) = ${(fields.rincian ?? '').toLowerCase()}`,
            isNull(mhsAsalTable.deletedAt),
          ),
        )
        .limit(1);

      let mhsAsalId: string;
      let outcome: 'inserted' | 'updated';
      if (existing) {
        if (!updateExisting) return 'skipped';
        await tx
          .update(mhsAsalTable)
          .set({ status: 'draft', updatedBy: actor.id, updatedAt: new Date(), rowVersion: existing.rowVersion + 1 })
          .where(eq(mhsAsalTable.id, existing.id));
        mhsAsalId = existing.id;
        outcome = 'updated';
      } else {
        const [created] = await tx
          .insert(mhsAsalTable)
          .values({
            prodiId: ctx.prodiId,
            kategori: fields.kategori,
            rincian: fields.rincian,
            status: 'draft',
            createdBy: actor.id,
            updatedBy: actor.id,
          })
          .returning({ id: mhsAsalTable.id });
        mhsAsalId = created!.id;
        outcome = 'inserted';
      }

      const yearPairs: Array<[string, number | null]> = [
        [period.ts2.id, fields.jumlahTs2],
        [period.ts1.id, fields.jumlahTs1],
        [period.ts.id, fields.jumlahTs],
      ];
      for (const [academicYearId, jumlah] of yearPairs) {
        if (jumlah === null) continue;
        await tx
          .insert(mhsAsalTahunTable)
          .values({ mhsAsalId, academicYearId, jumlah })
          .onConflictDoUpdate({
            target: [mhsAsalTahunTable.mhsAsalId, mhsAsalTahunTable.academicYearId],
            set: { jumlah },
          });
      }
      return outcome;
    },
  };

  const spec2a3: TableImportSpec = {
    key: '2a3',
    entityType: 'mhs_kondisi',
    requiresOpenPeriod: true,
    tableCodes: ['2.A.3'],
    sheetName: 'Tabel 2.A.3',
    filename: 'Templat Impor Tabel 2.A.3 - Kondisi Mahasiswa.xlsx',
    columns: [
      {
        header: 'Tahun Angkatan',
        required: true,
        description: 'TS-2, TS-1, TS, atau tahun akademik eksplisit (mis. 2024/2025).',
        dropdown: (ctx) => yearDropdown(ctx, 'ts2_ts'),
        width: 20,
      },
      { header: 'Mahasiswa Aktif pada TS', description: 'Jumlah mahasiswa angkatan tersebut yang aktif pada TS (>= 0).', width: 24 },
      { header: 'Lulus pada TS', description: 'Jumlah mahasiswa angkatan tersebut yang lulus pada TS (>= 0).', width: 18 },
      { header: 'Mengundurkan Diri/DO pada TS', description: 'Jumlah mahasiswa mengundurkan diri/DO pada TS (>= 0).', width: 28 },
    ],
    sampleRows: () => [
      ['TS-2', 85, 5, 2],
      ['TS-1', 96, 0, 1],
    ],
    instructions: ['Kolom Mahasiswa Baru diambil otomatis oleh sistem dari Tabel 2.A.1.'],
    prepareValidation: async (dbClient, ctx) => {
      if (!ctx.period) return { existingCohortIds: new Set<string>(), seenCohortIds: new Set<string>() };
      const existing = await dbClient
        .select({ cohortYearId: mhsKondisiTable.cohortYearId })
        .from(mhsKondisiTable)
        .where(and(eq(mhsKondisiTable.periodId, ctx.period.id), isNull(mhsKondisiTable.deletedAt)));
      return {
        existingCohortIds: new Set(existing.map((row) => row.cohortYearId)),
        seenCohortIds: new Set<string>(),
      };
    },
    validateRow: (raw, rowNumber, ctx, state) => {
      const issues: ImportIssue[] = [];
      const yearRaw = parseImportCells.requiredText(raw, 'Tahun Angkatan', issues);
      const resolvedYear = yearRaw && ctx.period ? resolveImportYear(yearRaw, ctx.period, 'ts2_ts') : null;
      if (yearRaw && !resolvedYear) {
        issues.push({ column: 'Tahun Angkatan', value: yearRaw, message: 'Tahun Angkatan harus dalam rentang TS-2 s.d. TS.' });
      }
      const aktifTs = parseImportCells.nonNegInt(raw, 'Mahasiswa Aktif pada TS', issues);
      const lulusTs = parseImportCells.nonNegInt(raw, 'Lulus pada TS', issues);
      const doTs = parseImportCells.nonNegInt(raw, 'Mengundurkan Diri/DO pada TS', issues);

      if (issues.length > 0 || !resolvedYear) return { row: rowNumber, outcome: 'error', issues };

      const seen = getSet(state, 'seenCohortIds');
      if (seen.has(resolvedYear.id)) {
        return { row: rowNumber, outcome: 'error', issues: [{ column: 'Tahun Angkatan', value: yearRaw, message: 'Tahun Angkatan duplikat di berkas.' }] };
      }
      seen.add(resolvedYear.id);

      const data = { cohortYearId: resolvedYear.id, aktifTs, lulusTs, doTs };
      const existing = (state.existingCohortIds as Set<string> | undefined) ?? new Set<string>();
      if (existing.has(resolvedYear.id)) {
        return {
          row: rowNumber,
          outcome: 'duplicate',
          data,
          issues: [{ column: 'Tahun Angkatan', value: yearRaw, message: 'Kondisi angkatan ini sudah ada. Centang perbarui untuk menimpa.' }],
        };
      }
      return { row: rowNumber, outcome: 'valid', data, issues: [] };
    },
    commitRow: async (tx, actor, row, ctx, updateExisting) => {
      const periodId = ctx.period!.id;
      const fields = row.result.data as { cohortYearId: string; aktifTs: number | null; lulusTs: number | null; doTs: number | null };
      const [existing] = await tx
        .select({ id: mhsKondisiTable.id, rowVersion: mhsKondisiTable.rowVersion })
        .from(mhsKondisiTable)
        .where(and(eq(mhsKondisiTable.periodId, periodId), eq(mhsKondisiTable.cohortYearId, fields.cohortYearId), isNull(mhsKondisiTable.deletedAt)))
        .limit(1);

      if (existing) {
        if (!updateExisting) return 'skipped';
        await tx
          .update(mhsKondisiTable)
          .set({ ...fields, status: 'draft', updatedBy: actor.id, updatedAt: new Date(), rowVersion: existing.rowVersion + 1 })
          .where(eq(mhsKondisiTable.id, existing.id));
        return 'updated';
      }

      await tx.insert(mhsKondisiTable).values({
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

  const spec2b1: TableImportSpec = {
    key: '2b1',
    entityType: 'kurikulum_pemetaan',
    requiresOpenPeriod: true,
    tableCodes: ['2.B.1', '2.B.2', '2.B.3'],
    sheetName: 'Tabel 2.B.1',
    filename: 'Templat Impor Tabel 2.B.1 - Isi Pembelajaran.xlsx',
    columns: [
      {
        header: 'Kode Mata Kuliah',
        required: true,
        description: 'Kode Mata Kuliah yang sudah terdaftar di Master Mata Kuliah.',
        dropdown: (ctx) => ctx.mataKuliah.all.map((item) => item.kode),
        width: 22,
      },
      {
        header: 'Kode Profil Lulusan',
        required: true,
        description: 'Kode Profil Lulusan yang sudah terdaftar di Master Profil Lulusan.',
        dropdown: (ctx) => ctx.profilLulusan.all.map((item) => item.kode),
        width: 24,
      },
    ],
    sampleRows: (ctx) => [
      [ctx.mataKuliah.all[0]?.kode ?? 'SI101', ctx.profilLulusan.all[0]?.kode ?? 'PL-01'],
      [ctx.mataKuliah.all[1]?.kode ?? 'SI102', ctx.profilLulusan.all[0]?.kode ?? 'PL-01'],
    ],
    instructions: [
      'Setiap baris menandai satu pemetaan Mata Kuliah ↔ Profil Lulusan.',
      'Impor menambahkan pemetaan baru tanpa menghapus pemetaan lama, dan memperbarui status Pemetaan Kurikulum.',
    ],
    prepareValidation: async (dbClient, ctx) => {
      const existing = await dbClient
        .select({ mkId: mkPlTable.mataKuliahId, plId: mkPlTable.profilLulusanId })
        .from(mkPlTable);
      return {
        existingPairs: new Set(existing.map((row) => `${row.mkId}::${row.plId}`)),
        seenPairs: new Set<string>(),
        prodiId: ctx.prodiId,
      };
    },
    validateRow: (raw, rowNumber, ctx, state) => {
      const issues: ImportIssue[] = [];
      const mkKode = parseImportCells.requiredText(raw, 'Kode Mata Kuliah', issues);
      const mk = mkKode ? ctx.mataKuliah.byKode.get(mkKode.toLowerCase()) : undefined;
      if (mkKode && !mk) issues.push({ column: 'Kode Mata Kuliah', value: mkKode, message: `Kode MK "${mkKode}" tidak ditemukan pada Master Mata Kuliah.` });

      const plKode = parseImportCells.requiredText(raw, 'Kode Profil Lulusan', issues);
      const pl = plKode ? ctx.profilLulusan.byKode.get(plKode.toLowerCase()) : undefined;
      if (plKode && !pl) issues.push({ column: 'Kode Profil Lulusan', value: plKode, message: `Kode PL "${plKode}" tidak ditemukan pada Master Profil Lulusan.` });

      if (issues.length > 0 || !mk || !pl) return { row: rowNumber, outcome: 'error', issues };

      const pairKey = `${mk.id}::${pl.id}`;
      const seen = getSet(state, 'seenPairs');
      if (seen.has(pairKey)) {
        return { row: rowNumber, outcome: 'error', issues: [{ column: 'Kode Mata Kuliah', value: mkKode, message: 'Pasangan MK–PL duplikat di berkas.' }] };
      }
      seen.add(pairKey);

      const data = { mataKuliahId: mk.id, profilLulusanId: pl.id };
      const existing = (state.existingPairs as Set<string> | undefined) ?? new Set<string>();
      if (existing.has(pairKey)) {
        return {
          row: rowNumber,
          outcome: 'duplicate',
          data,
          issues: [{ column: 'Kode Mata Kuliah', value: `${mkKode} ↔ ${plKode}`, message: 'Pemetaan MK–PL ini sudah ada.' }],
        };
      }
      return { row: rowNumber, outcome: 'valid', data, issues: [] };
    },
    commitRow: async (tx, _actor, row) => {
      const fields = row.result.data as { mataKuliahId: string; profilLulusanId: string };
      const inserted = await tx.insert(mkPlTable).values(fields).onConflictDoNothing().returning({ id: mkPlTable.id });
      return inserted.length > 0 ? 'inserted' : 'skipped';
    },
    afterCommit: async (tx, actor, _ctx, counts) => {
      if (counts.inserted > 0) await touchKurikulumPemetaan(tx, actor);
    },
  };

  const spec2b2: TableImportSpec = {
    key: '2b2',
    entityType: 'kurikulum_pemetaan',
    requiresOpenPeriod: true,
    tableCodes: ['2.B.1', '2.B.2', '2.B.3'],
    sheetName: 'Tabel 2.B.2',
    filename: 'Templat Impor Tabel 2.B.2 - Pemetaan CPL dan PL.xlsx',
    columns: [
      {
        header: 'Kode CPL',
        required: true,
        description: 'Kode CPL yang sudah terdaftar di Master CPL.',
        dropdown: (ctx) => ctx.cpl.all.map((item) => item.kode),
        width: 20,
      },
      {
        header: 'Kode Profil Lulusan',
        required: true,
        description: 'Kode Profil Lulusan yang sudah terdaftar di Master Profil Lulusan.',
        dropdown: (ctx) => ctx.profilLulusan.all.map((item) => item.kode),
        width: 24,
      },
    ],
    sampleRows: (ctx) => [
      [ctx.cpl.all[0]?.kode ?? 'CPL-01', ctx.profilLulusan.all[0]?.kode ?? 'PL-01'],
      [ctx.cpl.all[1]?.kode ?? 'CPL-02', ctx.profilLulusan.all[0]?.kode ?? 'PL-01'],
    ],
    instructions: ['Setiap baris menandai satu pemetaan CPL ↔ Profil Lulusan.'],
    prepareValidation: async (dbClient) => {
      const existing = await dbClient.select({ cplId: cplPlTable.cplId, plId: cplPlTable.profilLulusanId }).from(cplPlTable);
      return {
        existingPairs: new Set(existing.map((row) => `${row.cplId}::${row.plId}`)),
        seenPairs: new Set<string>(),
      };
    },
    validateRow: (raw, rowNumber, ctx, state) => {
      const issues: ImportIssue[] = [];
      const cplKode = parseImportCells.requiredText(raw, 'Kode CPL', issues);
      const cpl = cplKode ? ctx.cpl.byKode.get(cplKode.toLowerCase()) : undefined;
      if (cplKode && !cpl) issues.push({ column: 'Kode CPL', value: cplKode, message: `Kode CPL "${cplKode}" tidak ditemukan pada Master CPL.` });

      const plKode = parseImportCells.requiredText(raw, 'Kode Profil Lulusan', issues);
      const pl = plKode ? ctx.profilLulusan.byKode.get(plKode.toLowerCase()) : undefined;
      if (plKode && !pl) issues.push({ column: 'Kode Profil Lulusan', value: plKode, message: `Kode PL "${plKode}" tidak ditemukan pada Master Profil Lulusan.` });

      if (issues.length > 0 || !cpl || !pl) return { row: rowNumber, outcome: 'error', issues };

      const pairKey = `${cpl.id}::${pl.id}`;
      const seen = getSet(state, 'seenPairs');
      if (seen.has(pairKey)) {
        return { row: rowNumber, outcome: 'error', issues: [{ column: 'Kode CPL', value: cplKode, message: 'Pasangan CPL–PL duplikat di berkas.' }] };
      }
      seen.add(pairKey);

      const data = { cplId: cpl.id, profilLulusanId: pl.id };
      const existing = (state.existingPairs as Set<string> | undefined) ?? new Set<string>();
      if (existing.has(pairKey)) {
        return {
          row: rowNumber,
          outcome: 'duplicate',
          data,
          issues: [{ column: 'Kode CPL', value: `${cplKode} ↔ ${plKode}`, message: 'Pemetaan CPL–PL ini sudah ada.' }],
        };
      }
      return { row: rowNumber, outcome: 'valid', data, issues: [] };
    },
    commitRow: async (tx, _actor, row) => {
      const fields = row.result.data as { cplId: string; profilLulusanId: string };
      const inserted = await tx.insert(cplPlTable).values(fields).onConflictDoNothing().returning({ id: cplPlTable.id });
      return inserted.length > 0 ? 'inserted' : 'skipped';
    },
    afterCommit: async (tx, actor, _ctx, counts) => {
      if (counts.inserted > 0) await touchKurikulumPemetaan(tx, actor);
    },
  };

  const spec2b3: TableImportSpec = {
    key: '2b3',
    entityType: 'kurikulum_pemetaan',
    requiresOpenPeriod: true,
    tableCodes: ['2.B.1', '2.B.2', '2.B.3'],
    sheetName: 'Tabel 2.B.3',
    filename: 'Templat Impor Tabel 2.B.3 - Peta Pemenuhan CPL.xlsx',
    columns: [
      {
        header: 'Kode CPL',
        description: 'Kode CPL induk (wajib jika Kode CPMK sama pada lebih dari satu CPL).',
        dropdown: (ctx) => ctx.cpl.all.map((item) => item.kode),
        width: 18,
      },
      {
        header: 'Kode CPMK',
        required: true,
        description: 'Kode CPMK yang sudah terdaftar di Master CPMK.',
        dropdown: (ctx) => ctx.cpmk.all.map((item) => item.kode),
        width: 20,
      },
      {
        header: 'Kode Mata Kuliah',
        required: true,
        description: 'Kode Mata Kuliah yang sudah terdaftar di Master Mata Kuliah.',
        dropdown: (ctx) => ctx.mataKuliah.all.map((item) => item.kode),
        width: 22,
      },
    ],
    sampleRows: (ctx) => [
      [ctx.cpmk.all[0]?.cplKode ?? 'CPL-01', ctx.cpmk.all[0]?.kode ?? 'CPMK-01.1', ctx.mataKuliah.all[0]?.kode ?? 'SI101'],
      [ctx.cpmk.all[1]?.cplKode ?? 'CPL-01', ctx.cpmk.all[1]?.kode ?? 'CPMK-01.2', ctx.mataKuliah.all[1]?.kode ?? 'SI102'],
    ],
    instructions: ['Setiap baris menandai satu pemetaan CPMK ↔ Mata Kuliah untuk menyusun Peta Pemenuhan CPL per semester.'],
    prepareValidation: async (dbClient) => {
      const existing = await dbClient.select({ cpmkId: cpmkMkTable.cpmkId, mkId: cpmkMkTable.mataKuliahId }).from(cpmkMkTable);
      return {
        existingPairs: new Set(existing.map((row) => `${row.cpmkId}::${row.mkId}`)),
        seenPairs: new Set<string>(),
      };
    },
    validateRow: (raw, rowNumber, ctx, state) => {
      const issues: ImportIssue[] = [];
      const cplKode = parseImportCells.readCell(raw, 'Kode CPL');
      const cpmkKode = parseImportCells.requiredText(raw, 'Kode CPMK', issues);

      let cpmkId: string | null = null;
      if (cpmkKode) {
        if (cplKode) {
          const matched = ctx.cpmk.byCplAndKode.get(`${cplKode.toLowerCase()}::${cpmkKode.toLowerCase()}`);
          if (!matched) {
            issues.push({ column: 'Kode CPMK', value: cpmkKode, message: `CPMK "${cpmkKode}" di bawah CPL "${cplKode}" tidak ditemukan.` });
          } else {
            cpmkId = matched.id;
          }
        } else {
          const candidates = ctx.cpmk.byKode.get(cpmkKode.toLowerCase()) ?? [];
          if (candidates.length === 0) {
            issues.push({ column: 'Kode CPMK', value: cpmkKode, message: `Kode CPMK "${cpmkKode}" tidak ditemukan pada Master CPMK.` });
          } else if (candidates.length > 1) {
            issues.push({ column: 'Kode CPL', value: '', message: `Kode CPMK "${cpmkKode}" dipakai di beberapa CPL; isi kolom Kode CPL.` });
          } else {
            cpmkId = candidates[0]!.id;
          }
        }
      }

      const mkKode = parseImportCells.requiredText(raw, 'Kode Mata Kuliah', issues);
      const mk = mkKode ? ctx.mataKuliah.byKode.get(mkKode.toLowerCase()) : undefined;
      if (mkKode && !mk) issues.push({ column: 'Kode Mata Kuliah', value: mkKode, message: `Kode MK "${mkKode}" tidak ditemukan pada Master Mata Kuliah.` });

      if (issues.length > 0 || !cpmkId || !mk) return { row: rowNumber, outcome: 'error', issues };

      const pairKey = `${cpmkId}::${mk.id}`;
      const seen = getSet(state, 'seenPairs');
      if (seen.has(pairKey)) {
        return { row: rowNumber, outcome: 'error', issues: [{ column: 'Kode CPMK', value: cpmkKode, message: 'Pasangan CPMK–MK duplikat di berkas.' }] };
      }
      seen.add(pairKey);

      const data = { cpmkId, mataKuliahId: mk.id };
      const existing = (state.existingPairs as Set<string> | undefined) ?? new Set<string>();
      if (existing.has(pairKey)) {
        return {
          row: rowNumber,
          outcome: 'duplicate',
          data,
          issues: [{ column: 'Kode CPMK', value: `${cpmkKode} ↔ ${mkKode}`, message: 'Pemetaan CPMK–MK ini sudah ada.' }],
        };
      }
      return { row: rowNumber, outcome: 'valid', data, issues: [] };
    },
    commitRow: async (tx, _actor, row) => {
      const fields = row.result.data as { cpmkId: string; mataKuliahId: string };
      const inserted = await tx.insert(cpmkMkTable).values(fields).onConflictDoNothing().returning({ id: cpmkMkTable.id });
      return inserted.length > 0 ? 'inserted' : 'skipped';
    },
    afterCommit: async (tx, actor, _ctx, counts) => {
      if (counts.inserted > 0) await touchKurikulumPemetaan(tx, actor);
    },
  };

  const spec2b4: TableImportSpec = {
    key: '2b4',
    entityType: 'lulusan',
    requiresOpenPeriod: true,
    tableCodes: ['2.B.4', '2.B.5'],
    sheetName: 'Tabel 2.B.4',
    filename: 'Templat Impor Tabel 2.B.4 - Masa Tunggu Lulusan.xlsx',
    columns: [
      {
        header: 'Tahun Lulus',
        required: true,
        description: 'TS-2, TS-1, TS, atau tahun akademik eksplisit (mis. 2024/2025).',
        dropdown: (ctx) => yearDropdown(ctx, 'ts2_ts'),
        width: 20,
      },
      { header: 'Jumlah Lulusan', description: 'Jumlah total lulusan pada tahun tersebut (>= 0).', width: 18 },
      { header: 'Jumlah Terlacak', description: 'Jumlah lulusan yang terlacak (>= 0).', width: 18 },
      { header: 'Rata-rata Waktu Tunggu (Bulan)', description: 'Rata-rata masa tunggu mendapatkan pekerjaan dalam bulan (desimal >= 0).', width: 30 },
    ],
    sampleRows: () => [
      ['TS-2', 78, 65, 3.5],
      ['TS-1', 82, 70, 3.2],
    ],
    instructions: [
      'Tabel 2.B.4 dan 2.B.5 berbagi entitas Data Lulusan per tahun.',
      'Mengimpor 2.B.4 tidak menimpa kolom bidang/lingkup kerja dari 2.B.5.',
    ],
    prepareValidation: async (dbClient, ctx) => {
      const existing = await dbClient
        .select({ academicYearId: lulusanTable.academicYearId, rataTungguBulan: lulusanTable.rataTungguBulan })
        .from(lulusanTable)
        .where(and(eq(lulusanTable.prodiId, ctx.prodiId), isNull(lulusanTable.deletedAt)));
      return {
        existingWith2b4: new Set(existing.filter((row) => row.rataTungguBulan !== null).map((row) => row.academicYearId)),
        seenYearIds: new Set<string>(),
      };
    },
    validateRow: (raw, rowNumber, ctx, state) => {
      const issues: ImportIssue[] = [];
      const yearRaw = parseImportCells.requiredText(raw, 'Tahun Lulus', issues);
      const resolvedYear = yearRaw && ctx.period ? resolveImportYear(yearRaw, ctx.period, 'ts2_ts') : null;
      if (yearRaw && !resolvedYear) {
        issues.push({ column: 'Tahun Lulus', value: yearRaw, message: 'Tahun Lulus harus dalam rentang TS-2 s.d. TS.' });
      }
      const jumlahLulusan = parseImportCells.nonNegInt(raw, 'Jumlah Lulusan', issues);
      const jumlahTerlacak = parseImportCells.nonNegInt(raw, 'Jumlah Terlacak', issues);
      const rataTungguBulan = parseImportCells.nonNegDecimal(raw, 'Rata-rata Waktu Tunggu (Bulan)', issues);

      if (issues.length > 0 || !resolvedYear) return { row: rowNumber, outcome: 'error', issues };

      const seen = getSet(state, 'seenYearIds');
      if (seen.has(resolvedYear.id)) {
        return { row: rowNumber, outcome: 'error', issues: [{ column: 'Tahun Lulus', value: yearRaw, message: 'Tahun Lulus duplikat di berkas.' }] };
      }
      seen.add(resolvedYear.id);

      const data = { academicYearId: resolvedYear.id, jumlahLulusan, jumlahTerlacak, rataTungguBulan };
      const existingWith2b4 = (state.existingWith2b4 as Set<string> | undefined) ?? new Set<string>();
      if (existingWith2b4.has(resolvedYear.id)) {
        return {
          row: rowNumber,
          outcome: 'duplicate',
          data,
          issues: [{ column: 'Tahun Lulus', value: yearRaw, message: 'Masa tunggu lulusan tahun ini sudah diisi. Centang perbarui untuk menimpa.' }],
        };
      }
      return { row: rowNumber, outcome: 'valid', data, issues: [] };
    },
    commitRow: async (tx, actor, row, ctx, updateExisting) => {
      const fields = row.result.data as {
        academicYearId: string;
        jumlahLulusan: number | null;
        jumlahTerlacak: number | null;
        rataTungguBulan: string | null;
      };
      const [existing] = await tx
        .select({
          id: lulusanTable.id,
          rowVersion: lulusanTable.rowVersion,
          rataTungguBulan: lulusanTable.rataTungguBulan,
          jumlahLulusan: lulusanTable.jumlahLulusan,
          jumlahTerlacak: lulusanTable.jumlahTerlacak,
        })
        .from(lulusanTable)
        .where(and(eq(lulusanTable.prodiId, ctx.prodiId), eq(lulusanTable.academicYearId, fields.academicYearId), isNull(lulusanTable.deletedAt)))
        .limit(1);

      if (existing) {
        // Non-destructive merge: if 2.B.5 created this row first (rataTungguBulan is null), allow filling 2.B.4 columns without requiring updateExisting.
        const alreadyHas2b4 = existing.rataTungguBulan !== null;
        if (alreadyHas2b4 && !updateExisting) return 'skipped';
        await tx
          .update(lulusanTable)
          .set({
            jumlahLulusan: fields.jumlahLulusan ?? existing.jumlahLulusan,
            jumlahTerlacak: fields.jumlahTerlacak ?? existing.jumlahTerlacak,
            rataTungguBulan: fields.rataTungguBulan,
            status: 'draft',
            updatedBy: actor.id,
            updatedAt: new Date(),
            rowVersion: existing.rowVersion + 1,
          })
          .where(eq(lulusanTable.id, existing.id));
        return 'updated';
      }

      await tx.insert(lulusanTable).values({
        prodiId: ctx.prodiId,
        academicYearId: fields.academicYearId,
        jumlahLulusan: fields.jumlahLulusan,
        jumlahTerlacak: fields.jumlahTerlacak,
        rataTungguBulan: fields.rataTungguBulan,
        status: 'draft',
        createdBy: actor.id,
        updatedBy: actor.id,
      });
      return 'inserted';
    },
  };

  const spec2b5: TableImportSpec = {
    key: '2b5',
    entityType: 'lulusan',
    requiresOpenPeriod: true,
    tableCodes: ['2.B.4', '2.B.5'],
    sheetName: 'Tabel 2.B.5',
    filename: 'Templat Impor Tabel 2.B.5 - Bidang Kerja Lulusan.xlsx',
    columns: [
      {
        header: 'Tahun Lulus',
        required: true,
        description: 'TS-2, TS-1, TS, atau tahun akademik eksplisit (mis. 2024/2025).',
        dropdown: (ctx) => yearDropdown(ctx, 'ts2_ts'),
        width: 20,
      },
      { header: 'Jumlah Lulusan', description: 'Jumlah total lulusan pada tahun tersebut (>= 0).', width: 18 },
      { header: 'Jumlah Terlacak', description: 'Jumlah lulusan yang terlacak (>= 0).', width: 18 },
      { header: 'Bidang Infokom', description: 'Lulusan bekerja di bidang Infokom (>= 0).', width: 18 },
      { header: 'Bidang Non-Infokom', description: 'Lulusan bekerja di bidang Non-Infokom (>= 0).', width: 20 },
      { header: 'Lingkup Multinasional/Internasional', description: 'Lulusan bekerja di tingkat multinasional/internasional (>= 0).', width: 32 },
      { header: 'Lingkup Nasional', description: 'Lulusan bekerja di tingkat nasional (>= 0).', width: 18 },
      { header: 'Lingkup Wirausaha', description: 'Lulusan berwirausaha (>= 0).', width: 20 },
    ],
    sampleRows: () => [
      ['TS-2', 78, 65, 52, 13, 12, 48, 5],
      ['TS-1', 82, 70, 58, 12, 15, 50, 5],
    ],
    instructions: [
      'Tabel 2.B.5 berbagi entitas Data Lulusan dengan 2.B.4 per tahun.',
      'Mengimpor 2.B.5 tidak menimpa kolom Rata-rata Waktu Tunggu dari 2.B.4.',
    ],
    prepareValidation: async (dbClient, ctx) => {
      const existing = await dbClient
        .select({
          academicYearId: lulusanTable.academicYearId,
          infokom: lulusanTable.infokom,
          nonInfokom: lulusanTable.nonInfokom,
          multinasional: lulusanTable.multinasional,
          nasional: lulusanTable.nasional,
          wirausaha: lulusanTable.wirausaha,
        })
        .from(lulusanTable)
        .where(and(eq(lulusanTable.prodiId, ctx.prodiId), isNull(lulusanTable.deletedAt)));
      const existingWith2b5 = new Set(
        existing
          .filter((row) => row.infokom !== null || row.nonInfokom !== null || row.multinasional !== null || row.nasional !== null || row.wirausaha !== null)
          .map((row) => row.academicYearId),
      );
      return { existingWith2b5, seenYearIds: new Set<string>() };
    },
    validateRow: (raw, rowNumber, ctx, state) => {
      const issues: ImportIssue[] = [];
      const yearRaw = parseImportCells.requiredText(raw, 'Tahun Lulus', issues);
      const resolvedYear = yearRaw && ctx.period ? resolveImportYear(yearRaw, ctx.period, 'ts2_ts') : null;
      if (yearRaw && !resolvedYear) {
        issues.push({ column: 'Tahun Lulus', value: yearRaw, message: 'Tahun Lulus harus dalam rentang TS-2 s.d. TS.' });
      }
      const jumlahLulusan = parseImportCells.nonNegInt(raw, 'Jumlah Lulusan', issues);
      const jumlahTerlacak = parseImportCells.nonNegInt(raw, 'Jumlah Terlacak', issues);
      const infokom = parseImportCells.nonNegInt(raw, 'Bidang Infokom', issues);
      const nonInfokom = parseImportCells.nonNegInt(raw, 'Bidang Non-Infokom', issues);
      const multinasional = parseImportCells.nonNegInt(raw, 'Lingkup Multinasional/Internasional', issues);
      const nasional = parseImportCells.nonNegInt(raw, 'Lingkup Nasional', issues);
      const wirausaha = parseImportCells.nonNegInt(raw, 'Lingkup Wirausaha', issues);

      if (issues.length > 0 || !resolvedYear) return { row: rowNumber, outcome: 'error', issues };

      const seen = getSet(state, 'seenYearIds');
      if (seen.has(resolvedYear.id)) {
        return { row: rowNumber, outcome: 'error', issues: [{ column: 'Tahun Lulus', value: yearRaw, message: 'Tahun Lulus duplikat di berkas.' }] };
      }
      seen.add(resolvedYear.id);

      const data = { academicYearId: resolvedYear.id, jumlahLulusan, jumlahTerlacak, infokom, nonInfokom, multinasional, nasional, wirausaha };
      const existingWith2b5 = (state.existingWith2b5 as Set<string> | undefined) ?? new Set<string>();
      if (existingWith2b5.has(resolvedYear.id)) {
        return {
          row: rowNumber,
          outcome: 'duplicate',
          data,
          issues: [{ column: 'Tahun Lulus', value: yearRaw, message: 'Bidang kerja lulusan tahun ini sudah diisi. Centang perbarui untuk menimpa.' }],
        };
      }
      return { row: rowNumber, outcome: 'valid', data, issues: [] };
    },
    commitRow: async (tx, actor, row, ctx, updateExisting) => {
      const fields = row.result.data as {
        academicYearId: string;
        jumlahLulusan: number | null;
        jumlahTerlacak: number | null;
        infokom: number | null;
        nonInfokom: number | null;
        multinasional: number | null;
        nasional: number | null;
        wirausaha: number | null;
      };
      const [existing] = await tx
        .select({
          id: lulusanTable.id,
          rowVersion: lulusanTable.rowVersion,
          jumlahLulusan: lulusanTable.jumlahLulusan,
          jumlahTerlacak: lulusanTable.jumlahTerlacak,
          infokom: lulusanTable.infokom,
          nonInfokom: lulusanTable.nonInfokom,
          multinasional: lulusanTable.multinasional,
          nasional: lulusanTable.nasional,
          wirausaha: lulusanTable.wirausaha,
        })
        .from(lulusanTable)
        .where(and(eq(lulusanTable.prodiId, ctx.prodiId), eq(lulusanTable.academicYearId, fields.academicYearId), isNull(lulusanTable.deletedAt)))
        .limit(1);

      if (existing) {
        const alreadyHas2b5 =
          existing.infokom !== null ||
          existing.nonInfokom !== null ||
          existing.multinasional !== null ||
          existing.nasional !== null ||
          existing.wirausaha !== null;
        if (alreadyHas2b5 && !updateExisting) return 'skipped';
        await tx
          .update(lulusanTable)
          .set({
            jumlahLulusan: fields.jumlahLulusan ?? existing.jumlahLulusan,
            jumlahTerlacak: fields.jumlahTerlacak ?? existing.jumlahTerlacak,
            infokom: fields.infokom,
            nonInfokom: fields.nonInfokom,
            multinasional: fields.multinasional,
            nasional: fields.nasional,
            wirausaha: fields.wirausaha,
            status: 'draft',
            updatedBy: actor.id,
            updatedAt: new Date(),
            rowVersion: existing.rowVersion + 1,
          })
          .where(eq(lulusanTable.id, existing.id));
        return 'updated';
      }

      await tx.insert(lulusanTable).values({
        prodiId: ctx.prodiId,
        academicYearId: fields.academicYearId,
        jumlahLulusan: fields.jumlahLulusan,
        jumlahTerlacak: fields.jumlahTerlacak,
        infokom: fields.infokom,
        nonInfokom: fields.nonInfokom,
        multinasional: fields.multinasional,
        nasional: fields.nasional,
        wirausaha: fields.wirausaha,
        status: 'draft',
        createdBy: actor.id,
        updatedBy: actor.id,
      });
      return 'inserted';
    },
  };

  const spec2b6: TableImportSpec = {
    key: '2b6',
    entityType: 'kepuasan_survey',
    requiresOpenPeriod: true,
    tableCodes: ['2.B.6'],
    sheetName: 'Tabel 2.B.6',
    filename: 'Templat Impor Tabel 2.B.6 - Kepuasan Pengguna.xlsx',
    columns: [
      {
        header: 'Tahun Akademik',
        description: 'TS atau format YYYY/YYYY untuk tahun TS (otomatis TS jika dikosongkan).',
        dropdown: (ctx) => yearDropdown(ctx, 'ts'),
        width: 18,
      },
      { header: 'Jumlah Responden', description: 'Total responden pengguna lulusan pada survei TS (>= 0).', width: 20 },
      {
        header: 'Jenis Kemampuan',
        required: true,
        description: 'Salah satu dari 7 jenis kemampuan tetap sesuai instrumen.',
        dropdown: [...kemampuanLulusanOptions],
        width: 34,
      },
      { header: 'Sangat Baik (%)', description: 'Persentase penilaian Sangat Baik (0–100).', width: 16 },
      { header: 'Baik (%)', description: 'Persentase penilaian Baik (0–100).', width: 14 },
      { header: 'Cukup (%)', description: 'Persentase penilaian Cukup (0–100).', width: 14 },
      { header: 'Kurang (%)', description: 'Persentase penilaian Kurang (0–100).', width: 14 },
      { header: 'Rencana Tindak Lanjut', description: 'Rencana tindak lanjut oleh UPPS/PS.', width: 40 },
    ],
    sampleRows: () => [
      ['TS', 42, 'Kerjasama Tim', 65, 30, 5, 0, 'Mempertahankan proyek kelompok lintas mata kuliah.'],
      ['TS', 42, 'Keahlian di Bidang Prodi', 60, 32, 8, 0, 'Pemutakhiran kurikulum berbasis kebutuhan industri.'],
    ],
    instructions: [
      'Isi 1 baris untuk setiap Jenis Kemampuan (maksimal 7 baris untuk 7 kemampuan tetap instrumen).',
      'Jumlah persentase Sangat Baik + Baik + Cukup + Kurang idealnya 100%.',
    ],
    prepareValidation: async (dbClient, ctx) => {
      if (!ctx.period) return { existingKemampuan: new Set<string>(), seenKemampuan: new Set<string>() };
      const [survey] = await dbClient
        .select({ id: kepuasanSurveyTable.id })
        .from(kepuasanSurveyTable)
        .where(and(eq(kepuasanSurveyTable.prodiId, ctx.prodiId), eq(kepuasanSurveyTable.academicYearId, ctx.period.ts.id), isNull(kepuasanSurveyTable.deletedAt)))
        .limit(1);
      if (!survey) return { existingKemampuan: new Set<string>(), seenKemampuan: new Set<string>() };
      const items = await dbClient
        .select({ kemampuan: kepuasanItemTable.kemampuan })
        .from(kepuasanItemTable)
        .where(eq(kepuasanItemTable.surveyId, survey.id));
      return {
        existingKemampuan: new Set(items.map((item) => item.kemampuan.toLowerCase())),
        seenKemampuan: new Set<string>(),
      };
    },
    validateRow: (raw, rowNumber, ctx, state) => {
      const issues: ImportIssue[] = [];
      const yearRaw = parseImportCells.readCell(raw, 'Tahun Akademik');
      const resolvedYear = yearRaw ? (ctx.period ? resolveImportYear(yearRaw, ctx.period, 'ts') : null) : ctx.period?.ts ?? null;
      if (!resolvedYear) {
        issues.push({ column: 'Tahun Akademik', value: yearRaw, message: 'Tahun Akademik harus mengacu pada tahun TS periode aktif.' });
      }
      const jumlahResponden = parseImportCells.nonNegInt(raw, 'Jumlah Responden', issues);
      const kemampuanRaw = parseImportCells.requiredText(raw, 'Jenis Kemampuan', issues);
      const kemampuan = kemampuanRaw ? matchKemampuan(kemampuanRaw) : null;
      if (kemampuanRaw && !kemampuan) {
        issues.push({ column: 'Jenis Kemampuan', value: kemampuanRaw, message: 'Jenis Kemampuan tidak sesuai 7 kategori resmi instrumen.' });
      }
      const pctSangatBaik = parseImportCells.nonNegDecimal(raw, 'Sangat Baik (%)', issues, { max: 100 });
      const pctBaik = parseImportCells.nonNegDecimal(raw, 'Baik (%)', issues, { max: 100 });
      const pctCukup = parseImportCells.nonNegDecimal(raw, 'Cukup (%)', issues, { max: 100 });
      const pctKurang = parseImportCells.nonNegDecimal(raw, 'Kurang (%)', issues, { max: 100 });
      const rencanaTindakLanjut = parseImportCells.optionalText(raw, 'Rencana Tindak Lanjut');

      if (issues.length > 0 || !resolvedYear || !kemampuan) return { row: rowNumber, outcome: 'error', issues };

      const seen = getSet(state, 'seenKemampuan');
      const lowerKey = kemampuan.toLowerCase();
      if (seen.has(lowerKey)) {
        return { row: rowNumber, outcome: 'error', issues: [{ column: 'Jenis Kemampuan', value: kemampuanRaw, message: 'Jenis Kemampuan duplikat di dalam berkas.' }] };
      }
      seen.add(lowerKey);

      const data = {
        academicYearId: resolvedYear.id,
        jumlahResponden,
        kemampuan,
        pctSangatBaik,
        pctBaik,
        pctCukup,
        pctKurang,
        rencanaTindakLanjut,
      };
      const existing = (state.existingKemampuan as Set<string> | undefined) ?? new Set<string>();
      if (existing.has(lowerKey)) {
        return {
          row: rowNumber,
          outcome: 'duplicate',
          data,
          issues: [{ column: 'Jenis Kemampuan', value: kemampuan, message: 'Item kemampuan survei TS sudah ada. Centang perbarui untuk menimpa.' }],
        };
      }
      return { row: rowNumber, outcome: 'valid', data, issues: [] };
    },
    commitRow: async (tx, actor, row, ctx, updateExisting) => {
      const fields = row.result.data as {
        academicYearId: string;
        jumlahResponden: number | null;
        kemampuan: string;
        pctSangatBaik: string | null;
        pctBaik: string | null;
        pctCukup: string | null;
        pctKurang: string | null;
        rencanaTindakLanjut: string | null;
      };

      let [survey] = await tx
        .select({ id: kepuasanSurveyTable.id, rowVersion: kepuasanSurveyTable.rowVersion, jumlahResponden: kepuasanSurveyTable.jumlahResponden })
        .from(kepuasanSurveyTable)
        .where(and(eq(kepuasanSurveyTable.prodiId, ctx.prodiId), eq(kepuasanSurveyTable.academicYearId, fields.academicYearId), isNull(kepuasanSurveyTable.deletedAt)))
        .limit(1);

      if (!survey) {
        const [created] = await tx
          .insert(kepuasanSurveyTable)
          .values({
            prodiId: ctx.prodiId,
            academicYearId: fields.academicYearId,
            jumlahResponden: fields.jumlahResponden,
            status: 'draft',
            createdBy: actor.id,
            updatedBy: actor.id,
          })
          .returning({ id: kepuasanSurveyTable.id, rowVersion: kepuasanSurveyTable.rowVersion, jumlahResponden: kepuasanSurveyTable.jumlahResponden });
        survey = created!;
      } else if (fields.jumlahResponden !== null && fields.jumlahResponden !== survey.jumlahResponden) {
        await tx
          .update(kepuasanSurveyTable)
          .set({ jumlahResponden: fields.jumlahResponden, status: 'draft', updatedBy: actor.id, updatedAt: new Date(), rowVersion: survey.rowVersion + 1 })
          .where(eq(kepuasanSurveyTable.id, survey.id));
      }

      const [existingItem] = await tx
        .select({ id: kepuasanItemTable.id })
        .from(kepuasanItemTable)
        .where(and(eq(kepuasanItemTable.surveyId, survey.id), eq(kepuasanItemTable.kemampuan, fields.kemampuan)))
        .limit(1);

      if (existingItem) {
        if (!updateExisting) return 'skipped';
        await tx
          .update(kepuasanItemTable)
          .set({
            pctSangatBaik: fields.pctSangatBaik,
            pctBaik: fields.pctBaik,
            pctCukup: fields.pctCukup,
            pctKurang: fields.pctKurang,
            rencanaTindakLanjut: fields.rencanaTindakLanjut,
          })
          .where(eq(kepuasanItemTable.id, existingItem.id));
        return 'updated';
      }

      await tx.insert(kepuasanItemTable).values({
        surveyId: survey.id,
        kemampuan: fields.kemampuan,
        pctSangatBaik: fields.pctSangatBaik,
        pctBaik: fields.pctBaik,
        pctCukup: fields.pctCukup,
        pctKurang: fields.pctKurang,
        rencanaTindakLanjut: fields.rencanaTindakLanjut,
      });
      return 'inserted';
    },
    afterCommit: async (tx, _actor, ctx, counts) => {
      if (counts.inserted + counts.updated === 0 || !ctx.period) return;
      const [survey] = await tx
        .select({ id: kepuasanSurveyTable.id })
        .from(kepuasanSurveyTable)
        .where(and(eq(kepuasanSurveyTable.prodiId, ctx.prodiId), eq(kepuasanSurveyTable.academicYearId, ctx.period.ts.id), isNull(kepuasanSurveyTable.deletedAt)))
        .limit(1);
      if (!survey) return;
      // Ensure all 7 fixed instrument rows exist on the survey so the UI form and compiler stay consistent.
      await tx
        .insert(kepuasanItemTable)
        .values(kemampuanLulusanOptions.map((kemampuan) => ({ surveyId: survey.id, kemampuan })))
        .onConflictDoNothing();
    },
  };

  const spec2c: TableImportSpec = {
    key: '2c',
    entityType: 'fleksibilitas',
    requiresOpenPeriod: true,
    tableCodes: ['2.C'],
    sheetName: 'Tabel 2.C',
    filename: 'Templat Impor Tabel 2.C - Fleksibilitas Pembelajaran.xlsx',
    columns: [
      {
        header: 'Bentuk Pembelajaran',
        description: 'Pilih bentuk pembelajaran dari daftar referensi atau kosongkan jika menggunakan Bentuk Lainnya.',
        dropdown: (ctx) => ctx.refOptions.byType.bentuk_pembelajaran.map((item) => item.label),
        width: 34,
      },
      { header: 'Bentuk Lainnya', description: 'Isi teks bebas hanya jika Bentuk Pembelajaran dikosongkan.', width: 28 },
      { header: 'Jumlah TS-2', description: 'Jumlah mahasiswa peserta pada TS-2 (>= 0).', width: 14 },
      { header: 'Jumlah TS-1', description: 'Jumlah mahasiswa peserta pada TS-1 (>= 0).', width: 14 },
      { header: 'Jumlah TS', description: 'Jumlah mahasiswa peserta pada TS (>= 0).', width: 14 },
    ],
    sampleRows: (ctx) => {
      const firstRef = ctx.refOptions.byType.bentuk_pembelajaran[0]?.label ?? '';
      return [
        [firstRef, firstRef ? '' : '[Bentuk Pembelajaran 1]', 12, 18, 24],
        ['', '[Bentuk Pembelajaran Lainnya]', 5, 8, 10],
      ];
    },
    instructions: ['Isi tepat salah satu antara "Bentuk Pembelajaran" (referensi) atau "Bentuk Lainnya".'],
    prepareValidation: async (dbClient, ctx) => {
      const existing = await dbClient
        .select({ bentukId: fleksibilitasTable.bentukId, labelCustom: fleksibilitasTable.labelCustom })
        .from(fleksibilitasTable)
        .where(and(eq(fleksibilitasTable.prodiId, ctx.prodiId), isNull(fleksibilitasTable.deletedAt)));
      const existingKeys = new Set<string>();
      for (const row of existing) {
        if (row.bentukId) existingKeys.add(`ref::${row.bentukId}`);
        else if (row.labelCustom) existingKeys.add(`custom::${row.labelCustom.trim().toLowerCase()}`);
      }
      return { existingKeys, seenKeys: new Set<string>() };
    },
    validateRow: (raw, rowNumber, ctx, state) => {
      const issues: ImportIssue[] = [];
      const refLabel = parseImportCells.readCell(raw, 'Bentuk Pembelajaran');
      const customLabel = parseImportCells.readCell(raw, 'Bentuk Lainnya');

      let bentukId: string | null = null;
      let labelCustom: string | null = null;

      if (refLabel && customLabel) {
        issues.push({ column: 'Bentuk Lainnya', value: customLabel, message: 'Isi salah satu saja: Bentuk Pembelajaran atau Bentuk Lainnya.' });
      } else if (!refLabel && !customLabel) {
        issues.push({ column: 'Bentuk Pembelajaran', value: '', message: 'Salah satu antara Bentuk Pembelajaran atau Bentuk Lainnya wajib diisi.' });
      } else if (refLabel) {
        const option = ctx.refOptions.labelMapByType.bentuk_pembelajaran.get(refLabel.toLowerCase());
        if (!option) issues.push({ column: 'Bentuk Pembelajaran', value: refLabel, message: 'Bentuk Pembelajaran tidak ditemukan pada daftar referensi.' });
        else bentukId = option.id;
      } else {
        labelCustom = customLabel;
      }

      const jumlahTs2 = parseImportCells.nonNegInt(raw, 'Jumlah TS-2', issues);
      const jumlahTs1 = parseImportCells.nonNegInt(raw, 'Jumlah TS-1', issues);
      const jumlahTs = parseImportCells.nonNegInt(raw, 'Jumlah TS', issues);

      if (issues.length > 0) return { row: rowNumber, outcome: 'error', issues };

      const key = bentukId ? `ref::${bentukId}` : `custom::${labelCustom!.toLowerCase()}`;
      const seen = getSet(state, 'seenKeys');
      if (seen.has(key)) {
        return {
          row: rowNumber,
          outcome: 'error',
          issues: [{ column: bentukId ? 'Bentuk Pembelajaran' : 'Bentuk Lainnya', value: refLabel || customLabel, message: 'Bentuk pembelajaran duplikat di berkas.' }],
        };
      }
      seen.add(key);

      const data = { bentukId, labelCustom, jumlahTs2, jumlahTs1, jumlahTs };
      const existing = (state.existingKeys as Set<string> | undefined) ?? new Set<string>();
      if (existing.has(key)) {
        return {
          row: rowNumber,
          outcome: 'duplicate',
          data,
          issues: [{ column: bentukId ? 'Bentuk Pembelajaran' : 'Bentuk Lainnya', value: refLabel || customLabel, message: 'Bentuk pembelajaran ini sudah ada. Centang perbarui untuk menimpa.' }],
        };
      }
      return { row: rowNumber, outcome: 'valid', data, issues: [] };
    },
    commitRow: async (tx, actor, row, ctx, updateExisting) => {
      const period = ctx.period!;
      const fields = row.result.data as {
        bentukId: string | null;
        labelCustom: string | null;
        jumlahTs2: number | null;
        jumlahTs1: number | null;
        jumlahTs: number | null;
      };

      const whereClause = fields.bentukId
        ? and(eq(fleksibilitasTable.prodiId, ctx.prodiId), eq(fleksibilitasTable.bentukId, fields.bentukId), isNull(fleksibilitasTable.deletedAt))
        : and(eq(fleksibilitasTable.prodiId, ctx.prodiId), sql`lower(${fleksibilitasTable.labelCustom}) = ${fields.labelCustom!.toLowerCase()}`, isNull(fleksibilitasTable.deletedAt));

      const [existing] = await tx
        .select({ id: fleksibilitasTable.id, rowVersion: fleksibilitasTable.rowVersion })
        .from(fleksibilitasTable)
        .where(whereClause)
        .limit(1);

      let fleksibilitasId: string;
      let outcome: 'inserted' | 'updated';
      if (existing) {
        if (!updateExisting) return 'skipped';
        await tx
          .update(fleksibilitasTable)
          .set({ status: 'draft', updatedBy: actor.id, updatedAt: new Date(), rowVersion: existing.rowVersion + 1 })
          .where(eq(fleksibilitasTable.id, existing.id));
        fleksibilitasId = existing.id;
        outcome = 'updated';
      } else {
        const [created] = await tx
          .insert(fleksibilitasTable)
          .values({
            prodiId: ctx.prodiId,
            bentukId: fields.bentukId,
            labelCustom: fields.labelCustom,
            status: 'draft',
            createdBy: actor.id,
            updatedBy: actor.id,
          })
          .returning({ id: fleksibilitasTable.id });
        fleksibilitasId = created!.id;
        outcome = 'inserted';
      }

      const yearPairs: Array<[string, number | null]> = [
        [period.ts2.id, fields.jumlahTs2],
        [period.ts1.id, fields.jumlahTs1],
        [period.ts.id, fields.jumlahTs],
      ];
      for (const [academicYearId, jumlah] of yearPairs) {
        if (jumlah === null) continue;
        await tx
          .insert(fleksibilitasTahunTable)
          .values({ fleksibilitasId, academicYearId, jumlah })
          .onConflictDoUpdate({
            target: [fleksibilitasTahunTable.fleksibilitasId, fleksibilitasTahunTable.academicYearId],
            set: { jumlah },
          });
      }
      return outcome;
    },
  };

  const spec2d: TableImportSpec = {
    key: '2d',
    entityType: 'rekognisi',
    requiresOpenPeriod: true,
    tableCodes: ['2.D'],
    sheetName: 'Tabel 2.D',
    filename: 'Templat Impor Tabel 2.D - Rekognisi Lulusan.xlsx',
    columns: [
      {
        header: 'Sumber Rekognisi',
        description: 'Pilih sumber rekognisi dari daftar referensi atau kosongkan jika menggunakan Sumber Lainnya.',
        dropdown: (ctx) => ctx.refOptions.byType.sumber_rekognisi.map((item) => item.label),
        width: 30,
      },
      { header: 'Sumber Lainnya', description: 'Isi teks bebas hanya jika Sumber Rekognisi dikosongkan.', width: 26 },
      { header: 'Jenis Pengakuan', required: true, description: 'Jenis pengakuan/rekognisi kompetensi lulusan.', width: 34 },
      { header: 'Jumlah TS-2', description: 'Jumlah pengakuan pada TS-2 (>= 0).', width: 14 },
      { header: 'Jumlah TS-1', description: 'Jumlah pengakuan pada TS-1 (>= 0).', width: 14 },
      { header: 'Jumlah TS', description: 'Jumlah pengakuan pada TS (>= 0).', width: 14 },
    ],
    sampleRows: (ctx) => {
      const firstRef = ctx.refOptions.byType.sumber_rekognisi[0]?.label ?? '';
      return [
        [firstRef, firstRef ? '' : '[Sumber Rekognisi 1]', 'Sertifikasi Kompetensi BNSP', 15, 20, 25],
        ['', '[Asosiasi Profesi Lainnya]', 'Penghargaan Karya Inovasi Nasional', 2, 3, 4],
      ];
    },
    instructions: ['Isi tepat salah satu antara "Sumber Rekognisi" (referensi) atau "Sumber Lainnya", serta isi "Jenis Pengakuan".'],
    validateRow: (raw, rowNumber, ctx) => {
      const issues: ImportIssue[] = [];
      const refLabel = parseImportCells.readCell(raw, 'Sumber Rekognisi');
      const customLabel = parseImportCells.readCell(raw, 'Sumber Lainnya');

      let sumberId: string | null = null;
      let sumberCustom: string | null = null;

      if (refLabel && customLabel) {
        issues.push({ column: 'Sumber Lainnya', value: customLabel, message: 'Isi salah satu saja: Sumber Rekognisi atau Sumber Lainnya.' });
      } else if (!refLabel && !customLabel) {
        issues.push({ column: 'Sumber Rekognisi', value: '', message: 'Salah satu antara Sumber Rekognisi atau Sumber Lainnya wajib diisi.' });
      } else if (refLabel) {
        const option = ctx.refOptions.labelMapByType.sumber_rekognisi.get(refLabel.toLowerCase());
        if (!option) issues.push({ column: 'Sumber Rekognisi', value: refLabel, message: 'Sumber Rekognisi tidak ditemukan pada daftar referensi.' });
        else sumberId = option.id;
      } else {
        sumberCustom = customLabel;
      }

      const jenisPengakuan = parseImportCells.requiredText(raw, 'Jenis Pengakuan', issues);
      const jumlahTs2 = parseImportCells.nonNegInt(raw, 'Jumlah TS-2', issues);
      const jumlahTs1 = parseImportCells.nonNegInt(raw, 'Jumlah TS-1', issues);
      const jumlahTs = parseImportCells.nonNegInt(raw, 'Jumlah TS', issues);

      if (issues.length > 0) return { row: rowNumber, outcome: 'error', issues };

      return {
        row: rowNumber,
        outcome: 'valid',
        data: { sumberId, sumberCustom, jenisPengakuan, jumlahTs2, jumlahTs1, jumlahTs },
        issues: [],
      };
    },
    commitRow: async (tx, actor, row, ctx) => {
      const period = ctx.period!;
      const fields = row.result.data as {
        sumberId: string | null;
        sumberCustom: string | null;
        jenisPengakuan: string;
        jumlahTs2: number | null;
        jumlahTs1: number | null;
        jumlahTs: number | null;
      };
      const [created] = await tx
        .insert(rekognisiTable)
        .values({
          prodiId: ctx.prodiId,
          sumberId: fields.sumberId,
          sumberCustom: fields.sumberCustom,
          jenisPengakuan: fields.jenisPengakuan,
          status: 'draft',
          createdBy: actor.id,
          updatedBy: actor.id,
        })
        .returning({ id: rekognisiTable.id });

      const yearPairs: Array<[string, number | null]> = [
        [period.ts2.id, fields.jumlahTs2],
        [period.ts1.id, fields.jumlahTs1],
        [period.ts.id, fields.jumlahTs],
      ];
      for (const [academicYearId, jumlah] of yearPairs) {
        if (jumlah === null) continue;
        await tx
          .insert(rekognisiTahunTable)
          .values({ rekognisiId: created!.id, academicYearId, jumlah })
          .onConflictDoUpdate({
            target: [rekognisiTahunTable.rekognisiId, rekognisiTahunTable.academicYearId],
            set: { jumlah },
          });
      }
      return 'inserted';
    },
  };

  return [spec2a1, spec2a2, spec2a3, spec2b1, spec2b2, spec2b3, spec2b4, spec2b5, spec2b6, spec2c, spec2d];
}
