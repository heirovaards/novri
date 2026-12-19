import { and, eq, isNull, sql } from 'drizzle-orm';
import { aksesSistemOptions } from '@shared/constants/akses-sistem-options';
import type { ImportIssue } from '@shared/types/import-preview.type';
import { prasaranaTable } from '../../../db/tables/prasarana.table';
import { tataKelolaTable } from '../../../db/tables/tata-kelola.table';
import { visiMisiTable } from '../../../db/tables/visi-misi.table';
import { parseImportCells } from './parse-import-cells';
import type { TableImportSpec } from './table-import-spec.type';

const KEPEMILIKAN_VALUES = ['M', 'W'] as const;
const LISENSI_VALUES = ['L', 'P', 'T'] as const;

function matchEnumValue<T extends readonly string[]>(raw: string, values: T): T[number] | null {
  const lower = raw.trim().toLowerCase();
  if (!lower) return null;
  return values.find((item) => item.toLowerCase() === lower) ?? null;
}

/**
 * Returns the 3 import specs for Kriteria 5 and 6 (`51`, `52`, `6`). `52` reuses the same
 * `prasarana` upsert-by-name shape as `3a1`/`4a1`, setting `usePendidikan` instead.
 */
export function getKriteria56ImportSpecs(): TableImportSpec[] {
  const spec51: TableImportSpec = {
    key: '51',
    entityType: 'tata_kelola',
    requiresOpenPeriod: true,
    tableCodes: ['5.1'],
    sheetName: 'Tabel 5.1',
    filename: 'Templat Impor Tabel 5.1 - Sistem Tata Kelola.xlsx',
    columns: [
      {
        header: 'Jenis Tata Kelola',
        description: 'Pilih jenis dari daftar referensi atau kosongkan jika menggunakan Jenis Tata Kelola Lainnya.',
        dropdown: (ctx) => ctx.refOptions.byType.jenis_tata_kelola.map((item) => item.label),
        width: 26,
      },
      { header: 'Jenis Tata Kelola Lainnya', description: 'Isi teks bebas hanya jika Jenis Tata Kelola dikosongkan.', width: 26 },
      { header: 'Nama Sistem Informasi', required: true, description: 'Nama resmi sistem informasi.', width: 32 },
      { header: 'Akses', required: true, description: 'Lokal atau Internet.', dropdown: aksesSistemOptions.map((option) => option.label), width: 14 },
      { header: 'Unit Kerja/SDM Pengelola', required: true, description: 'Unit kerja atau SDM pengelola sistem.', width: 30 },
    ],
    sampleRows: (ctx) => {
      const jenis = ctx.refOptions.byType.jenis_tata_kelola[0]?.label ?? 'Pendidikan';
      return [
        [jenis, '', '[Nama Sistem Informasi Akademik]', 'Internet', 'Unit Teknologi Informasi'],
        ['', '[Jenis Lainnya]', '[Nama Sistem Lainnya]', 'Lokal', 'Bagian Administrasi'],
      ];
    },
    instructions: [
      'Isi tepat salah satu antara kolom "Jenis Tata Kelola" (referensi) atau "Jenis Tata Kelola Lainnya".',
      'Baris disimpan sebagai Draf; lampirkan berkas bukti sebelum mengajukan.',
    ],
    validateRow: (raw, rowNumber, ctx) => {
      const issues: ImportIssue[] = [];
      const jenisLabel = parseImportCells.readCell(raw, 'Jenis Tata Kelola');
      const jenisCustomRaw = parseImportCells.readCell(raw, 'Jenis Tata Kelola Lainnya');

      let jenisId: string | null = null;
      let jenisCustom: string | null = null;
      if (jenisLabel && jenisCustomRaw) {
        issues.push({ column: 'Jenis Tata Kelola Lainnya', value: jenisCustomRaw, message: 'Isi salah satu saja: Jenis Tata Kelola atau Jenis Tata Kelola Lainnya.' });
      } else if (!jenisLabel && !jenisCustomRaw) {
        issues.push({ column: 'Jenis Tata Kelola', value: '', message: 'Salah satu antara Jenis Tata Kelola atau Jenis Tata Kelola Lainnya wajib diisi.' });
      } else if (jenisLabel) {
        const option = ctx.refOptions.labelMapByType.jenis_tata_kelola.get(jenisLabel.toLowerCase());
        if (!option) issues.push({ column: 'Jenis Tata Kelola', value: jenisLabel, message: 'Jenis Tata Kelola tidak ditemukan pada daftar referensi.' });
        else jenisId = option.id;
      } else {
        jenisCustom = jenisCustomRaw;
      }

      const namaSistem = parseImportCells.requiredText(raw, 'Nama Sistem Informasi', issues);
      const aksesLabel = parseImportCells.requiredText(raw, 'Akses', issues);
      const aksesOption = aksesLabel ? aksesSistemOptions.find((option) => option.label.toLowerCase() === aksesLabel.toLowerCase()) : undefined;
      if (aksesLabel && !aksesOption) issues.push({ column: 'Akses', value: aksesLabel, message: 'Akses harus Lokal atau Internet.' });
      const unitPengelola = parseImportCells.requiredText(raw, 'Unit Kerja/SDM Pengelola', issues);

      if (issues.length > 0 || !aksesOption) return { row: rowNumber, outcome: 'error', issues };

      return { row: rowNumber, outcome: 'valid', data: { jenisId, jenisCustom, namaSistem, akses: aksesOption.value, unitPengelola }, issues: [] };
    },
    commitRow: async (tx, actor, row, ctx) => {
      const periodId = ctx.period!.id;
      const fields = row.result.data as { jenisId: string | null; jenisCustom: string | null; namaSistem: string; akses: 'lokal' | 'internet'; unitPengelola: string };
      await tx.insert(tataKelolaTable).values({
        prodiId: ctx.prodiId,
        periodId,
        jenisId: fields.jenisId,
        jenisCustom: fields.jenisCustom,
        namaSistem: fields.namaSistem,
        akses: fields.akses,
        unitPengelola: fields.unitPengelola,
        status: 'draft',
        createdBy: actor.id,
        updatedBy: actor.id,
      });
      return 'inserted';
    },
  };

  const spec52: TableImportSpec = {
    key: '52',
    entityType: 'prasarana',
    requiresOpenPeriod: true,
    tableCodes: ['5.2'],
    sheetName: 'Tabel 5.2',
    filename: 'Templat Impor Tabel 5.2 - Sarana Pendidikan.xlsx',
    columns: [
      { header: 'Nama Prasarana', required: true, description: 'Nama ruang kelas, laboratorium, ruang perpustakaan/baca, dll (unik per prodi).', width: 32 },
      { header: 'Daya Tampung', required: true, description: 'Daya tampung prasarana (bilangan bulat >= 0).', width: 14 },
      { header: 'Luas Ruang (m2)', required: true, description: 'Luas ruang dalam meter persegi (desimal >= 0).', width: 16 },
      { header: 'Kepemilikan', required: true, description: 'M = Milik sendiri, W = Sewa.', dropdown: [...KEPEMILIKAN_VALUES], width: 14 },
      { header: 'Lisensi', required: true, description: 'L = Berlisensi, P = Public Domain, T = Tidak Berlisensi.', dropdown: [...LISENSI_VALUES], width: 14 },
      { header: 'Perangkat', required: true, description: 'Perangkat keras, perangkat lunak, bandwidth, device, tool, bahan pustaka, dll.', width: 40 },
    ],
    sampleRows: () => [
      ['Ruang Kelas A101', 40, '64.00', 'M', 'L', 'Proyektor, AC, whiteboard'],
      ['Ruang Baca Perpustakaan FBTI', 30, '80.00', 'M', 'P', 'Rak buku, meja baca, katalog digital'],
    ],
    instructions: [
      'Prasarana yang sama dengan nama yang sudah ada (tidak membedakan huruf besar/kecil) akan ditandai ditemukan pada 5.2 tanpa menduplikasi baris; centang "Perbarui data yang sudah ada" untuk memperbarui atau menambah penggunaan Pendidikan pada prasarana itu.',
      'Link Bukti diunggah melalui aplikasi setelah impor.',
    ],
    prepareValidation: async (dbClient, ctx) => {
      const existing = await dbClient
        .select({ nama: prasaranaTable.nama })
        .from(prasaranaTable)
        .where(and(eq(prasaranaTable.prodiId, ctx.prodiId), isNull(prasaranaTable.deletedAt)));
      return { existingKeys: new Set(existing.map((row) => (row.nama ?? '').toLowerCase())), seenKeys: new Set<string>() };
    },
    validateRow: (raw, rowNumber, _ctx, state) => {
      const issues: ImportIssue[] = [];
      const nama = parseImportCells.requiredText(raw, 'Nama Prasarana', issues);
      const dayaTampung = parseImportCells.nonNegInt(raw, 'Daya Tampung', issues, { required: true });
      const luasM2 = parseImportCells.nonNegDecimal(raw, 'Luas Ruang (m2)', issues, { required: true });
      const kepemilikanRaw = parseImportCells.requiredText(raw, 'Kepemilikan', issues);
      const kepemilikan = kepemilikanRaw ? matchEnumValue(kepemilikanRaw, KEPEMILIKAN_VALUES) : null;
      if (kepemilikanRaw && !kepemilikan) issues.push({ column: 'Kepemilikan', value: kepemilikanRaw, message: 'Kepemilikan harus M atau W.' });
      const lisensiRaw = parseImportCells.requiredText(raw, 'Lisensi', issues);
      const lisensi = lisensiRaw ? matchEnumValue(lisensiRaw, LISENSI_VALUES) : null;
      if (lisensiRaw && !lisensi) issues.push({ column: 'Lisensi', value: lisensiRaw, message: 'Lisensi harus L, P, atau T.' });
      const perangkat = parseImportCells.requiredText(raw, 'Perangkat', issues);

      if (issues.length > 0 || !kepemilikan || !lisensi) return { row: rowNumber, outcome: 'error', issues };

      const key = nama.toLowerCase();
      const seenKeys = state.seenKeys as Set<string>;
      if (seenKeys.has(key)) {
        return { row: rowNumber, outcome: 'error', issues: [{ column: 'Nama Prasarana', value: nama, message: 'Nama Prasarana duplikat di dalam berkas.' }] };
      }
      seenKeys.add(key);

      const data = { nama, dayaTampung, luasM2, kepemilikan, lisensi, perangkat };
      const existingKeys = state.existingKeys as Set<string>;
      if (existingKeys.has(key)) {
        return {
          row: rowNumber,
          outcome: 'duplicate',
          data,
          issues: [{ column: 'Nama Prasarana', value: nama, message: 'Prasarana dengan nama ini sudah ada. Centang perbarui untuk menimpa dan menandai Pendidikan.' }],
        };
      }
      return { row: rowNumber, outcome: 'valid', data, issues: [] };
    },
    commitRow: async (tx, actor, row, ctx, updateExisting) => {
      const fields = row.result.data as { nama: string; dayaTampung: number | null; luasM2: string | null; kepemilikan: string; lisensi: string; perangkat: string };

      const [existing] = await tx
        .select({ id: prasaranaTable.id, rowVersion: prasaranaTable.rowVersion })
        .from(prasaranaTable)
        .where(and(eq(prasaranaTable.prodiId, ctx.prodiId), sql`lower(${prasaranaTable.nama}) = ${fields.nama.toLowerCase()}`, isNull(prasaranaTable.deletedAt)))
        .limit(1);

      if (existing) {
        if (!updateExisting) return 'skipped';
        await tx
          .update(prasaranaTable)
          .set({
            dayaTampung: fields.dayaTampung,
            luasM2: fields.luasM2,
            kepemilikan: fields.kepemilikan as 'M' | 'W',
            lisensi: fields.lisensi as 'L' | 'P' | 'T',
            perangkat: fields.perangkat,
            usePendidikan: true,
            status: 'draft',
            updatedBy: actor.id,
            updatedAt: new Date(),
            rowVersion: existing.rowVersion + 1,
          })
          .where(eq(prasaranaTable.id, existing.id));
        return 'updated';
      }

      await tx.insert(prasaranaTable).values({
        prodiId: ctx.prodiId,
        nama: fields.nama,
        dayaTampung: fields.dayaTampung,
        luasM2: fields.luasM2,
        kepemilikan: fields.kepemilikan as 'M' | 'W',
        lisensi: fields.lisensi as 'L' | 'P' | 'T',
        perangkat: fields.perangkat,
        usePendidikan: true,
        status: 'draft',
        createdBy: actor.id,
        updatedBy: actor.id,
      });
      return 'inserted';
    },
  };

  const spec6: TableImportSpec = {
    key: '6',
    entityType: 'visi_misi',
    requiresOpenPeriod: true,
    tableCodes: ['6'],
    sheetName: 'Tabel 6',
    filename: 'Templat Impor Tabel 6 - Visi Misi.xlsx',
    columns: [
      { header: 'Visi PT', required: true, description: 'Visi Perguruan Tinggi.', width: 40 },
      { header: 'Visi UPPS', required: true, description: 'Visi Unit Pengelola Program Studi.', width: 40 },
      { header: 'Visi Keilmuan PS', required: true, description: 'Visi keilmuan Program Studi.', width: 40 },
      { header: 'Misi PT', required: true, description: 'Misi Perguruan Tinggi.', width: 40 },
      { header: 'Misi UPPS', required: true, description: 'Misi Unit Pengelola Program Studi.', width: 40 },
    ],
    sampleRows: () => [['[Visi PT]', '[Visi UPPS]', '[Visi Keilmuan PS]', '[Misi PT]', '[Misi UPPS]'], ['', '', '', '', '']],
    instructions: [
      'Hanya satu baris per berkas yang diproses: Tabel 6 memuat satu baris Visi Misi per periode.',
      'Baris kedua pada templat hanya contoh kosong; hapus atau kosongkan sebelum mengunggah data ganda.',
    ],
    prepareValidation: async (dbClient, ctx) => {
      if (!ctx.period) return { existingKeys: false, seenKeys: new Set<string>() };
      const [existing] = await dbClient
        .select({ id: visiMisiTable.id })
        .from(visiMisiTable)
        .where(and(eq(visiMisiTable.periodId, ctx.period.id), isNull(visiMisiTable.deletedAt)))
        .limit(1);
      return { existingKeys: Boolean(existing), seenKeys: new Set<string>() };
    },
    validateRow: (raw, rowNumber, _ctx, state) => {
      const issues: ImportIssue[] = [];
      const visiPt = parseImportCells.requiredText(raw, 'Visi PT', issues);
      const visiUpps = parseImportCells.requiredText(raw, 'Visi UPPS', issues);
      const visiKeilmuanPs = parseImportCells.requiredText(raw, 'Visi Keilmuan PS', issues);
      const misiPt = parseImportCells.requiredText(raw, 'Misi PT', issues);
      const misiUpps = parseImportCells.requiredText(raw, 'Misi UPPS', issues);

      if (issues.length > 0) return { row: rowNumber, outcome: 'error', issues };

      const seenKeys = state.seenKeys as Set<string>;
      if (seenKeys.has('visi_misi')) {
        return { row: rowNumber, outcome: 'error', issues: [{ column: 'Visi PT', value: visiPt, message: 'Hanya satu baris Visi Misi per berkas yang diperbolehkan.' }] };
      }
      seenKeys.add('visi_misi');

      const data = { visiPt, visiUpps, visiKeilmuanPs, misiPt, misiUpps };
      if (state.existingKeys) {
        return {
          row: rowNumber,
          outcome: 'duplicate',
          data,
          issues: [{ column: 'Visi PT', value: visiPt, message: 'Visi Misi periode ini sudah ada. Centang perbarui untuk menimpa.' }],
        };
      }
      return { row: rowNumber, outcome: 'valid', data, issues: [] };
    },
    commitRow: async (tx, actor, row, ctx, updateExisting) => {
      const periodId = ctx.period!.id;
      const fields = row.result.data as { visiPt: string; visiUpps: string; visiKeilmuanPs: string; misiPt: string; misiUpps: string };

      const [existing] = await tx
        .select({ id: visiMisiTable.id, rowVersion: visiMisiTable.rowVersion })
        .from(visiMisiTable)
        .where(and(eq(visiMisiTable.periodId, periodId), isNull(visiMisiTable.deletedAt)))
        .limit(1);

      if (existing) {
        if (!updateExisting) return 'skipped';
        await tx
          .update(visiMisiTable)
          .set({ ...fields, status: 'draft', updatedBy: actor.id, updatedAt: new Date(), rowVersion: existing.rowVersion + 1 })
          .where(eq(visiMisiTable.id, existing.id));
        return 'updated';
      }

      await tx.insert(visiMisiTable).values({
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

  return [spec51, spec52, spec6];
}
