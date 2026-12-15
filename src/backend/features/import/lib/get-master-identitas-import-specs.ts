import { and, eq, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { jenisProgramValues } from '@shared/constants/jenis-program-values';
import { mahasiswaStatusLabels } from '@shared/constants/mahasiswa-status-labels';
import type { ImportIssue } from '@shared/types/import-preview.type';
import { cplTable } from '../../../db/tables/cpl.table';
import { cpmkTable } from '../../../db/tables/cpmk.table';
import { dosenTable } from '../../../db/tables/dosen.table';
import { dosenYearTable } from '../../../db/tables/dosen-year.table';
import { identitasPengusulTable } from '../../../db/tables/identitas-pengusul.table';
import { mahasiswaTable } from '../../../db/tables/mahasiswa.table';
import { mataKuliahTable } from '../../../db/tables/mata-kuliah.table';
import { mitraTable } from '../../../db/tables/mitra.table';
import { mkDosenTable } from '../../../db/tables/mk-dosen.table';
import { profilLulusanTable } from '../../../db/tables/profil-lulusan.table';
import { timPenyusunTable } from '../../../db/tables/tim-penyusun.table';
import { uppsProgramTable } from '../../../db/tables/upps-program.table';
import { buildDosenImportTemplate } from './build-dosen-import-template';
import { buildMahasiswaImportTemplate } from './build-mahasiswa-import-template';
import { parseImportCells } from './parse-import-cells';
import type { TableImportSpec } from './table-import-spec.type';
import { validateDosenImportRow } from './validate-dosen-import-row';
import { validateMahasiswaImportRow } from './validate-mahasiswa-import-row';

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

/**
 * Returns the 10 import specs for all 7 Master Data tables (`dosen`, `mahasiswa`, `mitra`,
 * `mata-kuliah`, `profil-lulusan`, `cpl`, `cpmk`) and all 3 Identitas parts
 * (`identitas-pengusul`, `upps-program`, `tim-penyusun`).
 */
export function getMasterIdentitasImportSpecs(): TableImportSpec[] {
  const dosenSpec: TableImportSpec = {
    key: 'dosen',
    entityType: 'dosen',
    requiresOpenPeriod: false,
    sheetName: 'Dosen',
    filename: 'Templat Impor Dosen.xlsx',
    columns: [
      { header: 'NIDN', required: true, description: 'Nomor Induk Dosen Nasional (unik per prodi).' },
      { header: 'Nama', required: true, description: 'Nama lengkap dosen beserta gelar.' },
      { header: 'Pendidikan Terakhir', description: 'S1, S2, S3, Sp-1, Sp-2, atau Profesi.', dropdown: ['S1', 'S2', 'S3', 'Sp-1', 'Sp-2', 'Profesi'] },
      {
        header: 'Jabatan Fungsional',
        description: 'Tenaga Pengajar, Asisten Ahli, Lektor, Lektor Kepala, atau Guru Besar.',
        dropdown: ['Tenaga Pengajar', 'Asisten Ahli', 'Lektor', 'Lektor Kepala', 'Guru Besar'],
      },
      { header: 'DTPR pada TS', required: true, description: 'Y jika merupakan DTPR pada TS, N jika bukan.', dropdown: ['Y', 'N'] },
      {
        header: 'Jabatan Struktural',
        description: 'Jabatan struktural (harus sesuai daftar referensi jika diisi).',
        dropdown: (ctx) => ctx.refOptions.byType.jabatan_struktural.map((item) => item.label),
      },
    ],
    sampleRows: () => [
      ['198001012010121001', '[Nama Dosen 1]', 'S3', 'Lektor', 'Y', ''],
      ['198002022010122002', '[Nama Dosen 2]', 'S2', 'Asisten Ahli', 'N', ''],
    ],
    instructions: ['Templat kompatibel dengan fitur Impor Dosen bawaan.'],
    buildTemplate: (ctx) => buildDosenImportTemplate(ctx.refOptions.byType.jabatan_struktural.map((item) => item.label)),
    prepareValidation: async (dbClient, ctx) => {
      const existing = await dbClient.select({ nidn: dosenTable.nidn }).from(dosenTable).where(eq(dosenTable.prodiId, ctx.prodiId));
      return {
        existingNidns: new Set(existing.map((row) => row.nidn)),
        seenNidns: new Set<string>(),
      };
    },
    validateRow: (raw, rowNumber, ctx, state) => {
      const existingNidns = (state.existingNidns as Set<string> | undefined) ?? new Set(ctx.dosen.all.map((row) => row.nidn));
      const seenNidns = getSet(state, 'seenNidns');
      const jabatanStrukturalByLabel = new Map<string, string>(
        ctx.refOptions.byType.jabatan_struktural.map((opt) => [opt.label.toLowerCase(), opt.id]),
      );
      return validateDosenImportRow(raw, rowNumber, { existingNidns, seenNidns, jabatanStrukturalByLabel });
    },
    commitRow: async (tx, _actor, row, ctx, updateExisting) => {
      const fields = row.result.data as {
        nidn: string;
        nama: string;
        pendidikanTerakhir: string | null;
        jabatanFungsional: string | null;
        isDtpr: boolean;
        jabatanStrukturalLabel: string | null;
      };
      const jabatanStrukturalId = fields.jabatanStrukturalLabel
        ? (ctx.refOptions.labelMapByType.jabatan_struktural.get(fields.jabatanStrukturalLabel.toLowerCase())?.id ?? null)
        : null;
      const tsYearId = ctx.period?.ts.id;

      if (row.result.outcome === 'duplicate') {
        if (!updateExisting) return 'skipped';
        const [existing] = await tx
          .select({ id: dosenTable.id })
          .from(dosenTable)
          .where(and(eq(dosenTable.prodiId, ctx.prodiId), eq(dosenTable.nidn, fields.nidn)));
        if (!existing) return 'skipped';

        await tx
          .update(dosenTable)
          .set({ nama: fields.nama, pendidikanTerakhir: fields.pendidikanTerakhir, jabatanFungsional: fields.jabatanFungsional })
          .where(eq(dosenTable.id, existing.id));

        if (tsYearId) {
          await tx
            .insert(dosenYearTable)
            .values({ dosenId: existing.id, academicYearId: tsYearId, isDtpr: fields.isDtpr, jabatanStrukturalId })
            .onConflictDoUpdate({
              target: [dosenYearTable.dosenId, dosenYearTable.academicYearId],
              set: { isDtpr: fields.isDtpr, jabatanStrukturalId },
            });
        }
        return 'updated';
      }

      const [created] = await tx
        .insert(dosenTable)
        .values({
          prodiId: ctx.prodiId,
          nidn: fields.nidn,
          nama: fields.nama,
          pendidikanTerakhir: fields.pendidikanTerakhir,
          jabatanFungsional: fields.jabatanFungsional,
        })
        .returning({ id: dosenTable.id });

      if (tsYearId && created) {
        await tx.insert(dosenYearTable).values({ dosenId: created.id, academicYearId: tsYearId, isDtpr: fields.isDtpr, jabatanStrukturalId });
      }
      return 'inserted';
    },
  };

  const mahasiswaSpec: TableImportSpec = {
    key: 'mahasiswa',
    entityType: 'mahasiswa',
    requiresOpenPeriod: false,
    sheetName: 'Mahasiswa',
    filename: 'Templat Impor Mahasiswa.xlsx',
    columns: [
      { header: 'NIM', required: true, description: 'Nomor Induk Mahasiswa (unik per prodi).' },
      { header: 'Nama', required: true, description: 'Nama lengkap mahasiswa.' },
      { header: 'Angkatan', required: true, description: 'Tahun masuk 4 digit (mis. 2023).' },
      { header: 'Jalur', required: true, description: 'Reguler atau RPL.', dropdown: ['Reguler', 'RPL'] },
      { header: 'Afirmasi', required: true, description: 'Y atau N.', dropdown: ['Y', 'N'] },
      { header: 'Kebutuhan Khusus', required: true, description: 'Y atau N.', dropdown: ['Y', 'N'] },
      { header: 'Status', required: true, description: 'Status akademik mahasiswa.', dropdown: Object.values(mahasiswaStatusLabels) },
    ],
    sampleRows: () => [
      ['2310100001', '[Nama Mahasiswa 1]', '2023', 'Reguler', 'N', 'N', 'Aktif'],
      ['2310100002', '[Nama Mahasiswa 2]', '2023', 'RPL', 'Y', 'N', 'Aktif'],
    ],
    instructions: ['Templat kompatibel dengan fitur Impor Mahasiswa bawaan.'],
    buildTemplate: () => buildMahasiswaImportTemplate(),
    prepareValidation: async (dbClient, ctx) => {
      const existing = await dbClient.select({ nim: mahasiswaTable.nim }).from(mahasiswaTable).where(eq(mahasiswaTable.prodiId, ctx.prodiId));
      return {
        existingNims: new Set(existing.map((row) => row.nim)),
        seenNims: new Set<string>(),
      };
    },
    validateRow: (raw, rowNumber, ctx, state) => {
      const existingNims = (state.existingNims as Set<string> | undefined) ?? new Set(ctx.mahasiswa.all.map((row) => row.nim));
      const seenNims = getSet(state, 'seenNims');
      const academicYearByStartYear = new Map<number, string>(ctx.academicYears.all.map((year) => [year.startYear, year.id]));
      return validateMahasiswaImportRow(raw, rowNumber, { existingNims, seenNims, academicYearByStartYear });
    },
    commitRow: async (tx, _actor, row, ctx, updateExisting) => {
      const fields = row.result.data as {
        nim: string;
        nama: string;
        angkatanYearId: string;
        jalur: 'reguler' | 'rpl';
        isAfirmasi: boolean;
        isKebutuhanKhusus: boolean;
        status: 'aktif' | 'lulus' | 'cuti' | 'mengundurkan_diri' | 'do';
      };

      if (row.result.outcome === 'duplicate') {
        if (!updateExisting) return 'skipped';
        const [existing] = await tx
          .select({ id: mahasiswaTable.id })
          .from(mahasiswaTable)
          .where(and(eq(mahasiswaTable.prodiId, ctx.prodiId), eq(mahasiswaTable.nim, fields.nim)));
        if (!existing) return 'skipped';

        await tx
          .update(mahasiswaTable)
          .set({
            nama: fields.nama,
            angkatanYearId: fields.angkatanYearId,
            jalur: fields.jalur,
            isAfirmasi: fields.isAfirmasi,
            isKebutuhanKhusus: fields.isKebutuhanKhusus,
            status: fields.status,
          })
          .where(eq(mahasiswaTable.id, existing.id));
        return 'updated';
      }

      await tx.insert(mahasiswaTable).values({
        prodiId: ctx.prodiId,
        nim: fields.nim,
        nama: fields.nama,
        angkatanYearId: fields.angkatanYearId,
        jalur: fields.jalur,
        isAfirmasi: fields.isAfirmasi,
        isKebutuhanKhusus: fields.isKebutuhanKhusus,
        status: fields.status,
      });
      return 'inserted';
    },
  };

  const mitraSpec: TableImportSpec = {
    key: 'mitra',
    entityType: 'mitra',
    requiresOpenPeriod: false,
    sheetName: 'Mitra',
    filename: 'Templat Impor Mitra.xlsx',
    columns: [
      { header: 'Nama Mitra', required: true, description: 'Nama institusi/organisasi mitra (unik per prodi, maks. 200 karakter).', width: 34 },
      {
        header: 'Jenis Mitra',
        description: 'Jenis mitra sesuai daftar referensi (opsional).',
        dropdown: (ctx) => ctx.refOptions.byType.jenis_mitra.map((item) => item.label),
        width: 28,
      },
      { header: 'Negara', description: 'Negara asal mitra (default: Indonesia jika kosong).', width: 22 },
    ],
    sampleRows: (ctx) => {
      const firstJenis = ctx.refOptions.byType.jenis_mitra[0]?.label ?? '';
      return [
        ['[Nama Mitra Industri 1]', firstJenis, 'Indonesia'],
        ['[Nama Mitra Akademik 2]', firstJenis, 'Singapura'],
      ];
    },
    instructions: ['Nama Mitra bersifat unik di dalam program studi. Jika sudah terdaftar, centang opsi perbarui untuk mengubah Jenis Mitra dan Negara.'],
    prepareValidation: async (dbClient, ctx) => {
      const existing = await dbClient.select({ nama: mitraTable.nama }).from(mitraTable).where(eq(mitraTable.prodiId, ctx.prodiId));
      return {
        existingNames: new Set(existing.map((row) => row.nama.trim().toLowerCase())),
        seenNames: new Set<string>(),
      };
    },
    validateRow: (raw, rowNumber, ctx, state) => {
      const issues: ImportIssue[] = [];
      const nama = parseImportCells.requiredText(raw, 'Nama Mitra', issues);
      if (nama.length > 200) issues.push({ column: 'Nama Mitra', value: nama, message: 'Nama Mitra maksimal 200 karakter.' });

      const jenisLabel = parseImportCells.readCell(raw, 'Jenis Mitra');
      let jenisId: string | null = null;
      if (jenisLabel) {
        const option = ctx.refOptions.labelMapByType.jenis_mitra.get(jenisLabel.toLowerCase());
        if (!option) {
          issues.push({ column: 'Jenis Mitra', value: jenisLabel, message: 'Jenis Mitra tidak ditemukan pada daftar referensi.' });
        } else {
          jenisId = option.id;
        }
      }

      const negaraRaw = parseImportCells.readCell(raw, 'Negara');
      const negara = negaraRaw || 'Indonesia';
      if (negara.length > 100) issues.push({ column: 'Negara', value: negara, message: 'Negara maksimal 100 karakter.' });

      if (issues.length > 0) return { row: rowNumber, outcome: 'error', issues };

      const normalized = nama.toLowerCase();
      const seenNames = getSet(state, 'seenNames');
      if (seenNames.has(normalized)) {
        return { row: rowNumber, outcome: 'error', issues: [{ column: 'Nama Mitra', value: nama, message: 'Nama Mitra duplikat di dalam berkas.' }] };
      }
      seenNames.add(normalized);

      const existingNames = (state.existingNames as Set<string> | undefined) ?? new Set(ctx.mitra.all.map((item) => item.nama.toLowerCase()));
      const data = { nama, jenisId, negara };
      if (existingNames.has(normalized)) {
        return {
          row: rowNumber,
          outcome: 'duplicate',
          data,
          issues: [{ column: 'Nama Mitra', value: nama, message: 'Mitra sudah terdaftar. Centang perbarui untuk menimpa.' }],
        };
      }
      return { row: rowNumber, outcome: 'valid', data, issues: [] };
    },
    commitRow: async (tx, _actor, row, ctx, updateExisting) => {
      const fields = row.result.data as { nama: string; jenisId: string | null; negara: string };
      const [existing] = await tx
        .select({ id: mitraTable.id })
        .from(mitraTable)
        .where(and(eq(mitraTable.prodiId, ctx.prodiId), sql`lower(${mitraTable.nama}) = ${fields.nama.toLowerCase()}`))
        .limit(1);

      if (existing) {
        if (!updateExisting) return 'skipped';
        await tx
          .update(mitraTable)
          .set({ nama: fields.nama, jenisId: fields.jenisId, negara: fields.negara, archivedAt: null, updatedAt: new Date() })
          .where(eq(mitraTable.id, existing.id));
        return 'updated';
      }

      await tx.insert(mitraTable).values({ prodiId: ctx.prodiId, nama: fields.nama, jenisId: fields.jenisId, negara: fields.negara });
      return 'inserted';
    },
  };

  const mataKuliahSpec: TableImportSpec = {
    key: 'mata-kuliah',
    entityType: 'mata_kuliah',
    requiresOpenPeriod: false,
    sheetName: 'Mata Kuliah',
    filename: 'Templat Impor Mata Kuliah.xlsx',
    columns: [
      { header: 'Kode MK', required: true, description: 'Kode unik mata kuliah (maks. 50 karakter).', width: 18 },
      { header: 'Nama Mata Kuliah', required: true, description: 'Nama mata kuliah (maks. 200 karakter).', width: 34 },
      { header: 'SKS', required: true, description: 'Jumlah SKS (bilangan bulat 1–8).', width: 12 },
      { header: 'Semester', required: true, description: 'Semester penyelenggaraan (bilangan bulat 1–14).', width: 14 },
      {
        header: 'NIDN Pengampu (Opsional)',
        description: 'Daftar NIDN dosen pengampu dipisahkan tanda titik koma (;) jika ingin menautkan langsung.',
        width: 30,
      },
    ],
    sampleRows: (ctx) => {
      const sampleNidn = ctx.dosen.all[0]?.nidn ?? '';
      return [
        ['SI101', '[Nama Mata Kuliah 1]', 3, 1, sampleNidn],
        ['SI102', '[Nama Mata Kuliah 2]', 2, 2, ''],
      ];
    },
    instructions: ['Jika kolom NIDN Pengampu diisi, setiap NIDN harus sudah terdaftar di Master Dosen.'],
    prepareValidation: async (dbClient, ctx) => {
      const existing = await dbClient.select({ kode: mataKuliahTable.kode }).from(mataKuliahTable).where(eq(mataKuliahTable.prodiId, ctx.prodiId));
      return {
        existingKodes: new Set(existing.map((row) => row.kode.trim().toLowerCase())),
        seenKodes: new Set<string>(),
      };
    },
    validateRow: (raw, rowNumber, ctx, state) => {
      const issues: ImportIssue[] = [];
      const kode = parseImportCells.requiredText(raw, 'Kode MK', issues);
      if (kode.length > 50) issues.push({ column: 'Kode MK', value: kode, message: 'Kode MK maksimal 50 karakter.' });
      const nama = parseImportCells.requiredText(raw, 'Nama Mata Kuliah', issues);
      if (nama.length > 200) issues.push({ column: 'Nama Mata Kuliah', value: nama, message: 'Nama Mata Kuliah maksimal 200 karakter.' });
      const sks = parseImportCells.nonNegInt(raw, 'SKS', issues, { required: true, min: 1, max: 8 });
      const semester = parseImportCells.nonNegInt(raw, 'Semester', issues, { required: true, min: 1, max: 14 });

      const pengampuRaw = parseImportCells.readCell(raw, 'NIDN Pengampu (Opsional)');
      const pengampuDosenIds: string[] = [];
      if (pengampuRaw) {
        const nidns = pengampuRaw
          .split(';')
          .map((item) => item.trim())
          .filter(Boolean);
        for (const nidn of nidns) {
          const dosen = ctx.dosen.byNidn.get(nidn);
          if (!dosen) {
            issues.push({ column: 'NIDN Pengampu (Opsional)', value: nidn, message: `NIDN "${nidn}" tidak ditemukan pada Master Dosen.` });
          } else if (!pengampuDosenIds.includes(dosen.id)) {
            pengampuDosenIds.push(dosen.id);
          }
        }
      }

      if (issues.length > 0) return { row: rowNumber, outcome: 'error', issues };

      const normalized = kode.toLowerCase();
      const seenKodes = getSet(state, 'seenKodes');
      if (seenKodes.has(normalized)) {
        return { row: rowNumber, outcome: 'error', issues: [{ column: 'Kode MK', value: kode, message: 'Kode MK duplikat di dalam berkas.' }] };
      }
      seenKodes.add(normalized);

      const existingKodes = (state.existingKodes as Set<string> | undefined) ?? new Set(ctx.mataKuliah.all.map((item) => item.kode.toLowerCase()));
      const data = { kode, nama, sks: sks!, semester: semester!, pengampuDosenIds };
      if (existingKodes.has(normalized)) {
        return {
          row: rowNumber,
          outcome: 'duplicate',
          data,
          issues: [{ column: 'Kode MK', value: kode, message: 'Kode MK sudah terdaftar. Centang perbarui untuk menimpa.' }],
        };
      }
      return { row: rowNumber, outcome: 'valid', data, issues: [] };
    },
    commitRow: async (tx, _actor, row, ctx, updateExisting) => {
      const fields = row.result.data as { kode: string; nama: string; sks: number; semester: number; pengampuDosenIds: string[] };
      const [existing] = await tx
        .select({ id: mataKuliahTable.id })
        .from(mataKuliahTable)
        .where(and(eq(mataKuliahTable.prodiId, ctx.prodiId), sql`lower(${mataKuliahTable.kode}) = ${fields.kode.toLowerCase()}`))
        .limit(1);

      let mkId: string;
      let outcome: 'inserted' | 'updated';
      if (existing) {
        if (!updateExisting) return 'skipped';
        await tx
          .update(mataKuliahTable)
          .set({ kode: fields.kode, nama: fields.nama, sks: fields.sks, semester: fields.semester, archivedAt: null, updatedAt: new Date() })
          .where(eq(mataKuliahTable.id, existing.id));
        mkId = existing.id;
        outcome = 'updated';
      } else {
        const [created] = await tx
          .insert(mataKuliahTable)
          .values({ prodiId: ctx.prodiId, kode: fields.kode, nama: fields.nama, sks: fields.sks, semester: fields.semester })
          .returning({ id: mataKuliahTable.id });
        mkId = created!.id;
        outcome = 'inserted';
      }

      if (fields.pengampuDosenIds.length > 0) {
        await tx.delete(mkDosenTable).where(eq(mkDosenTable.mataKuliahId, mkId));
        await tx.insert(mkDosenTable).values(fields.pengampuDosenIds.map((dosenId) => ({ mataKuliahId: mkId, dosenId }))).onConflictDoNothing();
      }
      return outcome;
    },
  };

  const profilLulusanSpec: TableImportSpec = {
    key: 'profil-lulusan',
    entityType: 'profil_lulusan',
    requiresOpenPeriod: false,
    sheetName: 'Profil Lulusan',
    filename: 'Templat Impor Profil Lulusan.xlsx',
    columns: [
      { header: 'Kode PL', required: true, description: 'Kode Profil Lulusan (mis. PL-01, unik per prodi).', width: 18 },
      { header: 'Deskripsi', required: true, description: 'Uraian Profil Lulusan.', width: 52 },
      { header: 'Urutan', description: 'Nomor urut tampilan (opsional, bilangan bulat >= 1).', width: 14 },
    ],
    sampleRows: () => [
      ['PL-01', '[Deskripsi Profil Lulusan 1]', 1],
      ['PL-02', '[Deskripsi Profil Lulusan 2]', 2],
    ],
    instructions: ['Kode PL bersifat unik di dalam program studi.'],
    prepareValidation: async (dbClient, ctx) => {
      const existing = await dbClient.select({ kode: profilLulusanTable.kode }).from(profilLulusanTable).where(eq(profilLulusanTable.prodiId, ctx.prodiId));
      return {
        existingKodes: new Set(existing.map((row) => row.kode.trim().toLowerCase())),
        seenKodes: new Set<string>(),
      };
    },
    validateRow: (raw, rowNumber, ctx, state) => {
      const issues: ImportIssue[] = [];
      const kode = parseImportCells.requiredText(raw, 'Kode PL', issues);
      if (kode.length > 50) issues.push({ column: 'Kode PL', value: kode, message: 'Kode PL maksimal 50 karakter.' });
      const deskripsi = parseImportCells.requiredText(raw, 'Deskripsi', issues);
      const sort = parseImportCells.nonNegInt(raw, 'Urutan', issues, { min: 1 });

      if (issues.length > 0) return { row: rowNumber, outcome: 'error', issues };

      const normalized = kode.toLowerCase();
      const seenKodes = getSet(state, 'seenKodes');
      if (seenKodes.has(normalized)) {
        return { row: rowNumber, outcome: 'error', issues: [{ column: 'Kode PL', value: kode, message: 'Kode PL duplikat di dalam berkas.' }] };
      }
      seenKodes.add(normalized);

      const existingKodes = (state.existingKodes as Set<string> | undefined) ?? new Set(ctx.profilLulusan.all.map((item) => item.kode.toLowerCase()));
      const data = { kode, deskripsi, sort: sort ?? rowNumber - 1 };
      if (existingKodes.has(normalized)) {
        return {
          row: rowNumber,
          outcome: 'duplicate',
          data,
          issues: [{ column: 'Kode PL', value: kode, message: 'Kode PL sudah terdaftar. Centang perbarui untuk menimpa.' }],
        };
      }
      return { row: rowNumber, outcome: 'valid', data, issues: [] };
    },
    commitRow: async (tx, _actor, row, ctx, updateExisting) => {
      const fields = row.result.data as { kode: string; deskripsi: string; sort: number };
      const [existing] = await tx
        .select({ id: profilLulusanTable.id })
        .from(profilLulusanTable)
        .where(and(eq(profilLulusanTable.prodiId, ctx.prodiId), sql`lower(${profilLulusanTable.kode}) = ${fields.kode.toLowerCase()}`))
        .limit(1);

      if (existing) {
        if (!updateExisting) return 'skipped';
        await tx
          .update(profilLulusanTable)
          .set({ kode: fields.kode, deskripsi: fields.deskripsi, sort: fields.sort, archivedAt: null })
          .where(eq(profilLulusanTable.id, existing.id));
        return 'updated';
      }

      await tx.insert(profilLulusanTable).values({ prodiId: ctx.prodiId, kode: fields.kode, deskripsi: fields.deskripsi, sort: fields.sort });
      return 'inserted';
    },
  };

  const cplSpec: TableImportSpec = {
    key: 'cpl',
    entityType: 'cpl',
    requiresOpenPeriod: false,
    sheetName: 'CPL',
    filename: 'Templat Impor CPL.xlsx',
    columns: [
      { header: 'Kode CPL', required: true, description: 'Kode Capaian Pembelajaran Lulusan (mis. CPL-01, unik per prodi).', width: 18 },
      { header: 'Deskripsi', required: true, description: 'Uraian rumusan CPL.', width: 52 },
      { header: 'Urutan', description: 'Nomor urut tampilan (opsional, bilangan bulat >= 1).', width: 14 },
    ],
    sampleRows: () => [
      ['CPL-01', '[Deskripsi Capaian Pembelajaran Lulusan 1]', 1],
      ['CPL-02', '[Deskripsi Capaian Pembelajaran Lulusan 2]', 2],
    ],
    instructions: ['Kode CPL bersifat unik di dalam program studi. Impor CPL terlebih dahulu sebelum mengimpor CPMK.'],
    prepareValidation: async (dbClient, ctx) => {
      const existing = await dbClient.select({ kode: cplTable.kode }).from(cplTable).where(eq(cplTable.prodiId, ctx.prodiId));
      return {
        existingKodes: new Set(existing.map((row) => row.kode.trim().toLowerCase())),
        seenKodes: new Set<string>(),
      };
    },
    validateRow: (raw, rowNumber, ctx, state) => {
      const issues: ImportIssue[] = [];
      const kode = parseImportCells.requiredText(raw, 'Kode CPL', issues);
      if (kode.length > 50) issues.push({ column: 'Kode CPL', value: kode, message: 'Kode CPL maksimal 50 karakter.' });
      const deskripsi = parseImportCells.requiredText(raw, 'Deskripsi', issues);
      const sort = parseImportCells.nonNegInt(raw, 'Urutan', issues, { min: 1 });

      if (issues.length > 0) return { row: rowNumber, outcome: 'error', issues };

      const normalized = kode.toLowerCase();
      const seenKodes = getSet(state, 'seenKodes');
      if (seenKodes.has(normalized)) {
        return { row: rowNumber, outcome: 'error', issues: [{ column: 'Kode CPL', value: kode, message: 'Kode CPL duplikat di dalam berkas.' }] };
      }
      seenKodes.add(normalized);

      const existingKodes = (state.existingKodes as Set<string> | undefined) ?? new Set(ctx.cpl.all.map((item) => item.kode.toLowerCase()));
      const data = { kode, deskripsi, sort: sort ?? rowNumber - 1 };
      if (existingKodes.has(normalized)) {
        return {
          row: rowNumber,
          outcome: 'duplicate',
          data,
          issues: [{ column: 'Kode CPL', value: kode, message: 'Kode CPL sudah terdaftar. Centang perbarui untuk menimpa.' }],
        };
      }
      return { row: rowNumber, outcome: 'valid', data, issues: [] };
    },
    commitRow: async (tx, _actor, row, ctx, updateExisting) => {
      const fields = row.result.data as { kode: string; deskripsi: string; sort: number };
      const [existing] = await tx
        .select({ id: cplTable.id })
        .from(cplTable)
        .where(and(eq(cplTable.prodiId, ctx.prodiId), sql`lower(${cplTable.kode}) = ${fields.kode.toLowerCase()}`))
        .limit(1);

      if (existing) {
        if (!updateExisting) return 'skipped';
        await tx
          .update(cplTable)
          .set({ kode: fields.kode, deskripsi: fields.deskripsi, sort: fields.sort, archivedAt: null })
          .where(eq(cplTable.id, existing.id));
        return 'updated';
      }

      await tx.insert(cplTable).values({ prodiId: ctx.prodiId, kode: fields.kode, deskripsi: fields.deskripsi, sort: fields.sort });
      return 'inserted';
    },
  };

  const cpmkSpec: TableImportSpec = {
    key: 'cpmk',
    entityType: 'cpmk',
    requiresOpenPeriod: false,
    sheetName: 'CPMK',
    filename: 'Templat Impor CPMK.xlsx',
    columns: [
      {
        header: 'Kode CPL',
        required: true,
        description: 'Kode CPL induk (harus sudah terdaftar di Master CPL).',
        dropdown: (ctx) => ctx.cpl.all.map((item) => item.kode),
        width: 18,
      },
      { header: 'Kode CPMK', required: true, description: 'Kode CPMK (unik dalam satu CPL, maks. 50 karakter).', width: 18 },
      { header: 'Deskripsi', required: true, description: 'Uraian rumusan CPMK.', width: 52 },
      { header: 'Urutan', description: 'Nomor urut tampilan (opsional, bilangan bulat >= 1).', width: 14 },
    ],
    sampleRows: (ctx) => {
      const sampleCpl = ctx.cpl.all[0]?.kode ?? 'CPL-01';
      return [
        [sampleCpl, 'CPMK-01.1', '[Deskripsi CPMK 1]', 1],
        [sampleCpl, 'CPMK-01.2', '[Deskripsi CPMK 2]', 2],
      ];
    },
    instructions: ['Pastikan Kode CPL sudah terdaftar di Master CPL sebelum mengimpor CPMK.'],
    prepareValidation: async (dbClient, ctx) => {
      const existing = await dbClient
        .select({ cplId: cpmkTable.cplId, kode: cpmkTable.kode })
        .from(cpmkTable)
        .innerJoin(cplTable, eq(cpmkTable.cplId, cplTable.id))
        .where(eq(cplTable.prodiId, ctx.prodiId));
      return {
        existingKeys: new Set(existing.map((row) => `${row.cplId}::${row.kode.trim().toLowerCase()}`)),
        seenKeys: new Set<string>(),
      };
    },
    validateRow: (raw, rowNumber, ctx, state) => {
      const issues: ImportIssue[] = [];
      const cplKode = parseImportCells.requiredText(raw, 'Kode CPL', issues);
      const cpl = cplKode ? ctx.cpl.byKode.get(cplKode.toLowerCase()) : undefined;
      if (cplKode && !cpl) {
        issues.push({ column: 'Kode CPL', value: cplKode, message: `Kode CPL "${cplKode}" tidak ditemukan pada Master CPL.` });
      }
      const kode = parseImportCells.requiredText(raw, 'Kode CPMK', issues);
      if (kode.length > 50) issues.push({ column: 'Kode CPMK', value: kode, message: 'Kode CPMK maksimal 50 karakter.' });
      const deskripsi = parseImportCells.requiredText(raw, 'Deskripsi', issues);
      const sort = parseImportCells.nonNegInt(raw, 'Urutan', issues, { min: 1 });

      if (issues.length > 0 || !cpl) return { row: rowNumber, outcome: 'error', issues };

      const key = `${cpl.id}::${kode.toLowerCase()}`;
      const seenKeys = getSet(state, 'seenKeys');
      if (seenKeys.has(key)) {
        return { row: rowNumber, outcome: 'error', issues: [{ column: 'Kode CPMK', value: kode, message: 'Kombinasi CPL + CPMK duplikat di dalam berkas.' }] };
      }
      seenKeys.add(key);

      const existingKeys =
        (state.existingKeys as Set<string> | undefined) ?? new Set(ctx.cpmk.all.map((item) => `${item.cplId}::${item.kode.toLowerCase()}`));
      const data = { cplId: cpl.id, kode, deskripsi, sort: sort ?? rowNumber - 1 };
      if (existingKeys.has(key)) {
        return {
          row: rowNumber,
          outcome: 'duplicate',
          data,
          issues: [{ column: 'Kode CPMK', value: kode, message: 'CPMK sudah terdaftar pada CPL ini. Centang perbarui untuk menimpa.' }],
        };
      }
      return { row: rowNumber, outcome: 'valid', data, issues: [] };
    },
    commitRow: async (tx, _actor, row, _ctx, updateExisting) => {
      const fields = row.result.data as { cplId: string; kode: string; deskripsi: string; sort: number };
      const [existing] = await tx
        .select({ id: cpmkTable.id })
        .from(cpmkTable)
        .where(and(eq(cpmkTable.cplId, fields.cplId), sql`lower(${cpmkTable.kode}) = ${fields.kode.toLowerCase()}`))
        .limit(1);

      if (existing) {
        if (!updateExisting) return 'skipped';
        await tx
          .update(cpmkTable)
          .set({ kode: fields.kode, deskripsi: fields.deskripsi, sort: fields.sort, archivedAt: null })
          .where(eq(cpmkTable.id, existing.id));
        return 'updated';
      }

      await tx.insert(cpmkTable).values({ cplId: fields.cplId, kode: fields.kode, deskripsi: fields.deskripsi, sort: fields.sort });
      return 'inserted';
    },
  };

  const currentYear = new Date().getFullYear();

  const identitasPengusulSpec: TableImportSpec = {
    key: 'identitas-pengusul',
    entityType: 'identitas_pengusul',
    requiresOpenPeriod: true,
    sheetName: 'Identitas Pengusul',
    filename: 'Templat Impor Identitas Pengusul.xlsx',
    columns: [
      { header: 'Perguruan Tinggi', required: true, description: 'Nama Perguruan Tinggi pengusul.', width: 34 },
      { header: 'UPPS', description: 'Nama Unit Pengelola Program Studi (Fakultas).', width: 34 },
      { header: 'Jenis Program', description: 'Sarjana, Sarjana Terapan, Magister, Doktor, atau Diploma.', dropdown: [...jenisProgramValues], width: 20 },
      { header: 'Nama Program Studi', description: 'Nama Program Studi yang diusulkan.', width: 28 },
      { header: 'Alamat', description: 'Alamat lengkap UPPS/PS.', width: 38 },
      { header: 'Nomor Telepon', description: 'Nomor telepon kontak.', width: 20 },
      { header: 'E-Mail', description: 'Alamat surel resmi program studi.', width: 28 },
      { header: 'Website', description: 'URL situs web resmi (diawali https:// atau http://).', width: 30 },
      { header: 'Nomor SK Pendirian PT', description: 'Nomor SK pendirian Perguruan Tinggi.', width: 26 },
      { header: 'Tanggal SK Pendirian PT', description: 'Tanggal SK pendirian PT (YYYY-MM-DD).', width: 22 },
      { header: 'Pejabat SK Pendirian PT', description: 'Pejabat penandatangan SK pendirian PT.', width: 28 },
      { header: 'Nomor SK Pembukaan PS', description: 'Nomor SK pembukaan Program Studi.', width: 26 },
      { header: 'Tanggal SK Pembukaan PS', description: 'Tanggal SK pembukaan PS (YYYY-MM-DD).', width: 22 },
      { header: 'Pejabat SK Pembukaan PS', description: 'Pejabat penandatangan SK pembukaan PS.', width: 28 },
      { header: 'Tahun Pertama Menerima Mahasiswa', description: 'Tahun 4 digit (1900–tahun sekarang).', width: 24 },
      {
        header: 'Peringkat Akreditasi',
        description: 'Peringkat akreditasi terbaru sesuai daftar referensi.',
        dropdown: (ctx) => ctx.refOptions.byType.peringkat_akreditasi.map((item) => item.label),
        width: 22,
      },
      { header: 'Nomor SK Akreditasi', description: 'Nomor SK BAN-PT / LAM terbaru.', width: 26 },
    ],
    sampleRows: (ctx) => {
      const samplePeringkat = ctx.refOptions.byType.peringkat_akreditasi[0]?.label ?? '';
      return [
        [
          '[Nama Perguruan Tinggi]',
          '[Nama Fakultas / UPPS]',
          'Sarjana',
          '[Nama Program Studi]',
          '[Alamat Lengkap Kampus]',
          '021-5703306',
          'prodi@contoh.ac.id',
          'https://prodi.contoh.ac.id',
          'SK-PT/001/1960',
          '1960-06-01',
          '[Nama Pejabat PT]',
          'SK-PS/001/2018',
          '2018-08-01',
          '[Nama Pejabat PS]',
          2018,
          samplePeringkat,
          'SK-LAM/001/2023',
        ],
      ];
    },
    instructions: [
      'Identitas Pengusul hanya memiliki 1 baris per periode LKPS. Jika data periode aktif sudah ada, centang perbarui untuk menimpanya.',
      'Lampiran 3 berkas SK (Pendirian PT, Pembukaan PS, Akreditasi) diunggah melalui halaman Identitas Pengusul setelah impor.',
    ],
    prepareValidation: async (dbClient, ctx) => {
      if (!ctx.period) return { hasExisting: false, seenRow: false };
      const [existing] = await dbClient
        .select({ id: identitasPengusulTable.id })
        .from(identitasPengusulTable)
        .where(and(eq(identitasPengusulTable.periodId, ctx.period.id), isNull(identitasPengusulTable.deletedAt)))
        .limit(1);
      return { hasExisting: Boolean(existing), seenRow: false };
    },
    validateRow: (raw, rowNumber, ctx, state) => {
      const issues: ImportIssue[] = [];
      const perguruanTinggi = parseImportCells.requiredText(raw, 'Perguruan Tinggi', issues);
      const upps = parseImportCells.optionalText(raw, 'UPPS');
      const jenisProgramRaw = parseImportCells.readCell(raw, 'Jenis Program');
      const jenisProgram = jenisProgramRaw ? matchEnumValue(jenisProgramRaw, jenisProgramValues) : null;
      if (jenisProgramRaw && !jenisProgram) {
        issues.push({ column: 'Jenis Program', value: jenisProgramRaw, message: 'Jenis Program tidak valid.' });
      }
      const namaPs = parseImportCells.optionalText(raw, 'Nama Program Studi');
      const alamat = parseImportCells.optionalText(raw, 'Alamat');
      const telepon = parseImportCells.optionalText(raw, 'Nomor Telepon');
      const email = parseImportCells.optionalText(raw, 'E-Mail');
      if (email && !z.email().safeParse(email).success) {
        issues.push({ column: 'E-Mail', value: email, message: 'Format e-mail tidak valid.' });
      }
      const website = parseImportCells.optionalText(raw, 'Website');
      if (website && !z.url().safeParse(website).success) {
        issues.push({ column: 'Website', value: website, message: 'Format URL Website tidak valid.' });
      }
      const skPtNomor = parseImportCells.optionalText(raw, 'Nomor SK Pendirian PT');
      const skPtTanggal = parseImportCells.isoDate(raw, 'Tanggal SK Pendirian PT', issues);
      const skPtPejabat = parseImportCells.optionalText(raw, 'Pejabat SK Pendirian PT');
      const skPsNomor = parseImportCells.optionalText(raw, 'Nomor SK Pembukaan PS');
      const skPsTanggal = parseImportCells.isoDate(raw, 'Tanggal SK Pembukaan PS', issues);
      const skPsPejabat = parseImportCells.optionalText(raw, 'Pejabat SK Pembukaan PS');
      const tahunPertama = parseImportCells.nonNegInt(raw, 'Tahun Pertama Menerima Mahasiswa', issues, { min: 1900, max: currentYear });

      const peringkatRaw = parseImportCells.readCell(raw, 'Peringkat Akreditasi');
      let peringkatId: string | null = null;
      if (peringkatRaw) {
        const option = ctx.refOptions.labelMapByType.peringkat_akreditasi.get(peringkatRaw.toLowerCase());
        if (!option) {
          issues.push({ column: 'Peringkat Akreditasi', value: peringkatRaw, message: 'Peringkat Akreditasi tidak ditemukan pada daftar referensi.' });
        } else {
          peringkatId = option.id;
        }
      }
      const skAkreditasiNomor = parseImportCells.optionalText(raw, 'Nomor SK Akreditasi');

      if (issues.length > 0) return { row: rowNumber, outcome: 'error', issues };

      if (state.seenRow) {
        return {
          row: rowNumber,
          outcome: 'error',
          issues: [{ column: 'Perguruan Tinggi', value: perguruanTinggi, message: 'Identitas Pengusul hanya boleh 1 baris per berkas.' }],
        };
      }
      state.seenRow = true;

      const data = {
        perguruanTinggi,
        upps,
        jenisProgram,
        namaPs,
        alamat,
        telepon,
        email,
        website,
        skPtNomor,
        skPtTanggal,
        skPtPejabat,
        skPsNomor,
        skPsTanggal,
        skPsPejabat,
        tahunPertama,
        peringkatId,
        skAkreditasiNomor,
      };

      if (state.hasExisting) {
        return {
          row: rowNumber,
          outcome: 'duplicate',
          data,
          issues: [{ column: 'Perguruan Tinggi', value: perguruanTinggi, message: 'Identitas Pengusul periode aktif sudah ada. Centang perbarui untuk menimpa.' }],
        };
      }
      return { row: rowNumber, outcome: 'valid', data, issues: [] };
    },
    commitRow: async (tx, actor, row, ctx, updateExisting) => {
      const periodId = ctx.period!.id;
      const fields = row.result.data as Record<string, unknown>;
      const [existing] = await tx
        .select({ id: identitasPengusulTable.id, rowVersion: identitasPengusulTable.rowVersion })
        .from(identitasPengusulTable)
        .where(and(eq(identitasPengusulTable.periodId, periodId), isNull(identitasPengusulTable.deletedAt)))
        .limit(1);

      if (existing) {
        if (!updateExisting) return 'skipped';
        await tx
          .update(identitasPengusulTable)
          .set({
            ...fields,
            status: 'draft',
            updatedBy: actor.id,
            updatedAt: new Date(),
            rowVersion: existing.rowVersion + 1,
          })
          .where(eq(identitasPengusulTable.id, existing.id));
        return 'updated';
      }

      await tx.insert(identitasPengusulTable).values({
        ...fields,
        prodiId: ctx.prodiId,
        periodId,
        status: 'draft',
        createdBy: actor.id,
        updatedBy: actor.id,
      });
      return 'inserted';
    },
  };

  const uppsProgramSpec: TableImportSpec = {
    key: 'upps-program',
    entityType: 'upps_program',
    requiresOpenPeriod: true,
    sheetName: 'Daftar PS UPPS',
    filename: 'Templat Impor Daftar PS UPPS.xlsx',
    columns: [
      { header: 'Jenis Program', required: true, description: 'Sarjana, Sarjana Terapan, Magister, Doktor, atau Diploma.', dropdown: [...jenisProgramValues], width: 20 },
      { header: 'Nama Program Studi', required: true, description: 'Nama Program Studi di bawah UPPS.', width: 32 },
      {
        header: 'Peringkat Akreditasi',
        description: 'Peringkat akreditasi PS sesuai daftar referensi.',
        dropdown: (ctx) => ctx.refOptions.byType.peringkat_akreditasi.map((item) => item.label),
        width: 22,
      },
      { header: 'Nomor SK', description: 'Nomor SK Akreditasi PS.', width: 24 },
      { header: 'Tanggal SK', description: 'Tanggal SK Akreditasi (YYYY-MM-DD).', width: 18 },
      { header: 'Tanggal Kadaluarsa', description: 'Tanggal berakhir akreditasi (YYYY-MM-DD, harus >= Tanggal SK).', width: 20 },
      { header: 'Program Studi Ini (Y/N)', description: 'Isi Y hanya untuk baris PS pengusul (maks. 1 baris per periode).', dropdown: ['Y', 'N'], width: 22 },
      { header: 'Jumlah Mahasiswa TS', description: 'Jumlah mahasiswa aktif saat TS (bilangan bulat >= 0).', width: 20 },
    ],
    sampleRows: (ctx) => {
      const samplePeringkat = ctx.refOptions.byType.peringkat_akreditasi[0]?.label ?? '';
      return [
        ['Sarjana', '[Nama Program Studi Ini]', samplePeringkat, 'SK-LAM/001/2023', '2023-08-01', '2028-08-01', 'Y', 320],
        ['Sarjana', '[Nama Program Studi Lain di UPPS]', samplePeringkat, 'SK-BAN/002/2022', '2022-05-10', '2027-05-10', 'N', 280],
      ];
    },
    instructions: ['Maksimal satu baris per periode dapat ditandai "Program Studi Ini = Y".'],
    prepareValidation: async (dbClient, ctx) => {
      if (!ctx.period) return { existingByKey: new Map<string, boolean>(), hasExistingSelf: false, seenKeys: new Set<string>(), seenSelf: false };
      const existing = await dbClient
        .select({ jenisProgram: uppsProgramTable.jenisProgram, namaPs: uppsProgramTable.namaPs, isSelf: uppsProgramTable.isSelf })
        .from(uppsProgramTable)
        .where(and(eq(uppsProgramTable.periodId, ctx.period.id), isNull(uppsProgramTable.deletedAt)));
      return {
        existingKeys: new Set(existing.map((row) => `${(row.jenisProgram ?? '').toLowerCase()}::${(row.namaPs ?? '').trim().toLowerCase()}`)),
        hasExistingSelf: existing.some((row) => row.isSelf),
        seenKeys: new Set<string>(),
        seenSelf: false,
      };
    },
    validateRow: (raw, rowNumber, ctx, state) => {
      const issues: ImportIssue[] = [];
      const jenisProgramRaw = parseImportCells.requiredText(raw, 'Jenis Program', issues);
      const jenisProgram = jenisProgramRaw ? matchEnumValue(jenisProgramRaw, jenisProgramValues) : null;
      if (jenisProgramRaw && !jenisProgram) {
        issues.push({ column: 'Jenis Program', value: jenisProgramRaw, message: 'Jenis Program tidak valid.' });
      }
      const namaPs = parseImportCells.requiredText(raw, 'Nama Program Studi', issues);
      const peringkatRaw = parseImportCells.readCell(raw, 'Peringkat Akreditasi');
      let peringkatId: string | null = null;
      if (peringkatRaw) {
        const option = ctx.refOptions.labelMapByType.peringkat_akreditasi.get(peringkatRaw.toLowerCase());
        if (!option) {
          issues.push({ column: 'Peringkat Akreditasi', value: peringkatRaw, message: 'Peringkat Akreditasi tidak ditemukan pada daftar referensi.' });
        } else {
          peringkatId = option.id;
        }
      }
      const skNomor = parseImportCells.optionalText(raw, 'Nomor SK');
      const skTanggal = parseImportCells.isoDate(raw, 'Tanggal SK', issues);
      const tanggalKadaluarsa = parseImportCells.isoDate(raw, 'Tanggal Kadaluarsa', issues);
      if (skTanggal && tanggalKadaluarsa && tanggalKadaluarsa < skTanggal) {
        issues.push({ column: 'Tanggal Kadaluarsa', value: tanggalKadaluarsa, message: 'Tanggal Kadaluarsa tidak boleh lebih awal dari Tanggal SK.' });
      }
      const isSelf = parseImportCells.boolYN(raw, 'Program Studi Ini (Y/N)', issues, { defaultValue: false });
      const jumlahMahasiswaTs = parseImportCells.nonNegInt(raw, 'Jumlah Mahasiswa TS', issues, { max: 1_000_000 });

      if (isSelf && state.seenSelf) {
        issues.push({ column: 'Program Studi Ini (Y/N)', value: 'Y', message: 'Hanya satu baris yang boleh ditandai "Program Studi Ini = Y".' });
      }

      if (issues.length > 0 || !jenisProgram) return { row: rowNumber, outcome: 'error', issues };

      const key = `${jenisProgram.toLowerCase()}::${namaPs.toLowerCase()}`;
      const seenKeys = getSet(state, 'seenKeys');
      if (seenKeys.has(key)) {
        return { row: rowNumber, outcome: 'error', issues: [{ column: 'Nama Program Studi', value: namaPs, message: 'Program Studi duplikat di dalam berkas.' }] };
      }
      seenKeys.add(key);

      const existingKeys = (state.existingKeys as Set<string> | undefined) ?? new Set<string>();
      const isExisting = existingKeys.has(key);
      if (isSelf && !isExisting && state.hasExistingSelf) {
        return {
          row: rowNumber,
          outcome: 'error',
          issues: [{ column: 'Program Studi Ini (Y/N)', value: 'Y', message: 'Periode aktif sudah memiliki baris "Program Studi Ini".' }],
        };
      }
      if (isSelf) state.seenSelf = true;

      const data = { jenisProgram, namaPs, peringkatId, skNomor, skTanggal, tanggalKadaluarsa, isSelf, jumlahMahasiswaTs };
      if (isExisting) {
        return {
          row: rowNumber,
          outcome: 'duplicate',
          data,
          issues: [{ column: 'Nama Program Studi', value: namaPs, message: 'Program Studi sudah terdaftar pada periode ini. Centang perbarui untuk menimpa.' }],
        };
      }
      return { row: rowNumber, outcome: 'valid', data, issues: [] };
    },
    commitRow: async (tx, actor, row, ctx, updateExisting) => {
      const periodId = ctx.period!.id;
      const fields = row.result.data as {
        jenisProgram: string;
        namaPs: string;
        peringkatId: string | null;
        skNomor: string | null;
        skTanggal: string | null;
        tanggalKadaluarsa: string | null;
        isSelf: boolean;
        jumlahMahasiswaTs: number | null;
      };
      const [existing] = await tx
        .select({ id: uppsProgramTable.id, rowVersion: uppsProgramTable.rowVersion })
        .from(uppsProgramTable)
        .where(
          and(
            eq(uppsProgramTable.periodId, periodId),
            isNull(uppsProgramTable.deletedAt),
            sql`lower(${uppsProgramTable.jenisProgram}) = ${fields.jenisProgram.toLowerCase()}`,
            sql`lower(${uppsProgramTable.namaPs}) = ${fields.namaPs.toLowerCase()}`,
          ),
        )
        .limit(1);

      if (existing) {
        if (!updateExisting) return 'skipped';
        await tx
          .update(uppsProgramTable)
          .set({
            ...fields,
            status: 'draft',
            updatedBy: actor.id,
            updatedAt: new Date(),
            rowVersion: existing.rowVersion + 1,
          })
          .where(eq(uppsProgramTable.id, existing.id));
        return 'updated';
      }

      await tx.insert(uppsProgramTable).values({
        ...fields,
        prodiId: ctx.prodiId,
        periodId,
        status: 'draft',
        createdBy: actor.id,
        updatedBy: actor.id,
      });
      return 'inserted';
    },
  };

  const timPenyusunSpec: TableImportSpec = {
    key: 'tim-penyusun',
    entityType: 'tim_penyusun',
    requiresOpenPeriod: true,
    sheetName: 'Tim Penyusun',
    filename: 'Templat Impor Tim Penyusun.xlsx',
    columns: [
      { header: 'Nama', required: true, description: 'Nama lengkap anggota tim penyusun.', width: 32 },
      { header: 'NIDN', description: 'NIDN anggota (jika cocok dengan Master Dosen, otomatis ditautkan).', width: 22 },
      { header: 'Jabatan', description: 'Jabatan dalam tim penyusun atau di program studi.', width: 28 },
      { header: 'Tanggal Pengisian', description: 'Tanggal pengisian (YYYY-MM-DD).', width: 20 },
      { header: 'Sudah Tanda Tangan (Y/N)', description: 'Y jika sudah menandatangani, N jika belum.', dropdown: ['Y', 'N'], width: 24 },
    ],
    sampleRows: (ctx) => {
      const sampleNidn = ctx.dosen.all[0]?.nidn ?? '198001012010121001';
      return [
        ['[Nama Anggota Tim 1]', sampleNidn, 'Ketua Tim Penyusun', '2026-01-15', 'Y'],
        ['[Nama Anggota Tim 2]', '', 'Anggota Tim Penyusun', '2026-01-15', 'N'],
      ];
    },
    instructions: ['Anggota tim penyusun tidak harus berasal dari Master Dosen; kolom NIDN bersifat opsional.'],
    validateRow: (raw, rowNumber, ctx) => {
      const issues: ImportIssue[] = [];
      const nama = parseImportCells.requiredText(raw, 'Nama', issues);
      if (nama.length > 200) issues.push({ column: 'Nama', value: nama, message: 'Nama maksimal 200 karakter.' });
      const nidn = parseImportCells.optionalText(raw, 'NIDN');
      if (nidn && nidn.length > 32) issues.push({ column: 'NIDN', value: nidn, message: 'NIDN maksimal 32 karakter.' });
      const jabatan = parseImportCells.optionalText(raw, 'Jabatan');
      const tanggalPengisian = parseImportCells.isoDate(raw, 'Tanggal Pengisian', issues);
      const sudahTandaTangan = parseImportCells.boolYN(raw, 'Sudah Tanda Tangan (Y/N)', issues, { defaultValue: false });

      if (issues.length > 0) return { row: rowNumber, outcome: 'error', issues };

      const dosenId = nidn ? (ctx.dosen.byNidn.get(nidn)?.id ?? null) : null;
      return {
        row: rowNumber,
        outcome: 'valid',
        data: { dosenId, nama, nidn, jabatan, tanggalPengisian, sudahTandaTangan },
        issues: [],
      };
    },
    commitRow: async (tx, actor, row, ctx) => {
      const periodId = ctx.period!.id;
      const fields = row.result.data as {
        dosenId: string | null;
        nama: string;
        nidn: string | null;
        jabatan: string | null;
        tanggalPengisian: string | null;
        sudahTandaTangan: boolean;
      };

      await tx.insert(timPenyusunTable).values({
        prodiId: ctx.prodiId,
        periodId,
        dosenId: fields.dosenId,
        nama: fields.nama,
        nidn: fields.nidn,
        jabatan: fields.jabatan,
        tanggalPengisian: fields.tanggalPengisian,
        sudahTandaTangan: fields.sudahTandaTangan,
        status: 'draft',
        createdBy: actor.id,
        updatedBy: actor.id,
      });
      return 'inserted';
    },
  };

  return [
    dosenSpec,
    mahasiswaSpec,
    mitraSpec,
    mataKuliahSpec,
    profilLulusanSpec,
    cplSpec,
    cpmkSpec,
    identitasPengusulSpec,
    uppsProgramSpec,
    timPenyusunSpec,
  ];
}
