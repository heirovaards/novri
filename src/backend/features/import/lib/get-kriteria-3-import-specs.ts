import { and, eq, isNull, sql } from 'drizzle-orm';
import { lingkupOptions } from '@shared/constants/lingkup-options';
import { jenisPublikasiOptions } from '@shared/constants/jenis-publikasi-options';
import type { ImportIssue } from '@shared/types/import-preview.type';
import { hkiTable } from '../../../db/tables/hki.table';
import { kerjasamaTable } from '../../../db/tables/kerjasama.table';
import { kerjasamaDanaTable } from '../../../db/tables/kerjasama-dana.table';
import { pengembanganDtprTable } from '../../../db/tables/pengembangan-dtpr.table';
import { prasaranaTable } from '../../../db/tables/prasarana.table';
import { publikasiTable } from '../../../db/tables/publikasi.table';
import { tridharmaTable } from '../../../db/tables/tridharma.table';
import { tridharmaDanaTable } from '../../../db/tables/tridharma-dana.table';
import { tridharmaDosenTable } from '../../../db/tables/tridharma-dosen.table';
import { tridharmaMahasiswaTable } from '../../../db/tables/tridharma-mahasiswa.table';
import { parseImportCells } from './parse-import-cells';
import { resolveImportYear } from './resolve-import-year';
import type { TableImportSpec } from './table-import-spec.type';

const KEPEMILIKAN_VALUES = ['M', 'W'] as const;
const LISENSI_VALUES = ['L', 'P', 'T'] as const;
const LINGKUP_VALUES = lingkupOptions.map((option) => option.value);
const JENIS_PUBLIKASI_VALUES = jenisPublikasiOptions.map((option) => option.value);

function matchEnumValue<T extends readonly string[]>(raw: string, values: T): T[number] | null {
  const lower = raw.trim().toLowerCase();
  if (!lower) return null;
  return values.find((item) => item.toLowerCase() === lower) ?? null;
}

function splitList(raw: string): string[] {
  return raw
    .split(';')
    .map((item) => item.trim())
    .filter(Boolean);
}

/**
 * Returns the 6 import specs for Kriteria 3 — Relevansi Penelitian (`3a1`, `3a2`, `3a3`, `3c1`,
 * `3c2`, `3c3`). Imported rows for entities with child tables (`tridharma_dosen`,
 * `tridharma_mahasiswa`, `tridharma_dana`, `kerjasama_dana`) populate those children in the same
 * `commitRow` transaction, per the workgroup's agreed contract.
 */
export function getKriteria3ImportSpecs(): TableImportSpec[] {
  const spec3a1: TableImportSpec = {
    key: '3a1',
    entityType: 'prasarana',
    requiresOpenPeriod: true,
    tableCodes: ['3.A.1'],
    sheetName: 'Tabel 3.A.1',
    filename: 'Templat Impor Tabel 3.A.1 - Sarana Penelitian.xlsx',
    columns: [
      { header: 'Nama Prasarana', required: true, description: 'Nama laboratorium atau prasarana penelitian (unik per prodi).', width: 32 },
      { header: 'Daya Tampung', required: true, description: 'Daya tampung prasarana (bilangan bulat >= 0).', width: 14 },
      { header: 'Luas Ruang (m2)', required: true, description: 'Luas ruang dalam meter persegi (desimal >= 0).', width: 16 },
      { header: 'Kepemilikan', required: true, description: 'M = Milik sendiri, W = Sewa.', dropdown: [...KEPEMILIKAN_VALUES], width: 14 },
      { header: 'Lisensi', required: true, description: 'L = Berlisensi, P = Public Domain, T = Tidak Berlisensi.', dropdown: [...LISENSI_VALUES], width: 14 },
      { header: 'Perangkat', required: true, description: 'Perangkat keras, perangkat lunak, bandwidth, device, tool, dll.', width: 40 },
    ],
    sampleRows: () => [
      ['Laboratorium Rekayasa Perangkat Lunak', 30, '96.00', 'M', 'L', 'PC 30 unit, server, lisensi IDE, bandwidth 100 Mbps'],
      ['Laboratorium Basis Data dan Jaringan', 25, '84.00', 'M', 'L', 'PC 25 unit, switch, router, lisensi DBMS'],
    ],
    instructions: [
      'Prasarana yang sama dengan nama yang sudah ada (tidak membedakan huruf besar/kecil) akan ditandai ditemukan pada 3.A.1 tanpa menduplikasi baris; centang "Perbarui data yang sudah ada" untuk memperbarui atau menambah penggunaan Penelitian pada prasarana itu.',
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
          issues: [{ column: 'Nama Prasarana', value: nama, message: 'Prasarana dengan nama ini sudah ada. Centang perbarui untuk menimpa dan menandai Penelitian.' }],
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
            usePenelitian: true,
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
        usePenelitian: true,
        status: 'draft',
        createdBy: actor.id,
        updatedBy: actor.id,
      });
      return 'inserted';
    },
  };

  const spec3a2: TableImportSpec = {
    key: '3a2',
    entityType: 'tridharma',
    requiresOpenPeriod: true,
    tableCodes: ['3.A.2'],
    sheetName: 'Tabel 3.A.2',
    filename: 'Templat Impor Tabel 3.A.2 - Penelitian DTPR.xlsx',
    columns: [
      { header: 'Judul Penelitian', required: true, description: 'Judul penelitian (maks. 500 karakter).', width: 40 },
      { header: 'NIDN Ketua', required: true, description: 'NIDN ketua penelitian (harus terdaftar di Master Dosen).', dropdown: (ctx) => ctx.dosen.all.map((item) => item.nidn), width: 20 },
      { header: 'NIDN Anggota (Opsional)', description: 'NIDN anggota dosen, pisahkan dengan titik koma (;). Tidak boleh memuat NIDN Ketua.', width: 28 },
      { header: 'NIM Mahasiswa Terlibat (Opsional)', description: 'NIM mahasiswa yang terlibat, pisahkan dengan titik koma (;).', width: 28 },
      { header: 'Jenis Hibah Penelitian', required: true, description: 'Jenis hibah sesuai daftar referensi.', dropdown: (ctx) => ctx.refOptions.byType.jenis_hibah.map((item) => item.label), width: 26 },
      { header: 'Sumber', required: true, description: 'L = Lokal/Wilayah, N = Nasional, I = Internasional.', dropdown: [...LINGKUP_VALUES], width: 12 },
      { header: 'Durasi (Tahun)', required: true, description: 'Durasi penelitian dalam tahun (bilangan bulat >= 1).', width: 16 },
      { header: 'Pendanaan TS-2 (Rp)', description: 'Nominal rupiah penuh untuk TS-2 (kosongkan jika tidak ada).', width: 20 },
      { header: 'Pendanaan TS-1 (Rp)', description: 'Nominal rupiah penuh untuk TS-1 (kosongkan jika tidak ada).', width: 20 },
      { header: 'Pendanaan TS (Rp)', description: 'Nominal rupiah penuh untuk TS (kosongkan jika tidak ada).', width: 20 },
    ],
    sampleRows: (ctx) => {
      const ketua1 = ctx.dosen.all[0];
      const ketua2 = ctx.dosen.all[1];
      const hibah = ctx.refOptions.byType.jenis_hibah[0]?.label ?? 'Hibah Internal PT';
      return [
        [`[Judul Penelitian 1]`, ketua1?.nidn ?? '198001012010121001', '', '', hibah, 'L', 1, 50000000, 55000000, 60000000],
        [`[Judul Penelitian 2]`, ketua2?.nidn ?? '198002022010122002', '', '', hibah, 'N', 2, 0, 75000000, 80000000],
      ];
    },
    instructions: [
      'Setiap baris menjadi satu penelitian baru berstatus Draf; evidensi (Link Bukti) diunggah melalui aplikasi setelah impor.',
      'Isi pendanaan untuk minimal salah satu dari TS-2, TS-1, atau TS (0 diperbolehkan, kosong berarti tidak dianggarkan).',
      'Anggota dan Mahasiswa yang Terlibat bersifat opsional dan dapat ditambahkan/diubah melalui aplikasi setelah impor.',
    ],
    validateRow: (raw, rowNumber, ctx) => {
      const issues: ImportIssue[] = [];
      const judul = parseImportCells.requiredText(raw, 'Judul Penelitian', issues);

      const ketuaNidn = parseImportCells.requiredText(raw, 'NIDN Ketua', issues);
      const ketua = ketuaNidn ? ctx.dosen.byNidn.get(ketuaNidn) : undefined;
      if (ketuaNidn && !ketua) issues.push({ column: 'NIDN Ketua', value: ketuaNidn, message: `NIDN "${ketuaNidn}" tidak ditemukan pada Master Dosen.` });

      const anggotaIds = new Set<string>();
      for (const nidn of splitList(parseImportCells.readCell(raw, 'NIDN Anggota (Opsional)'))) {
        const dosen = ctx.dosen.byNidn.get(nidn);
        if (!dosen) {
          issues.push({ column: 'NIDN Anggota (Opsional)', value: nidn, message: `NIDN "${nidn}" tidak ditemukan pada Master Dosen.` });
        } else if (ketua && dosen.id === ketua.id) {
          issues.push({ column: 'NIDN Anggota (Opsional)', value: nidn, message: 'NIDN Anggota tidak boleh sama dengan NIDN Ketua.' });
        } else {
          anggotaIds.add(dosen.id);
        }
      }

      const mahasiswaIds = new Set<string>();
      for (const nim of splitList(parseImportCells.readCell(raw, 'NIM Mahasiswa Terlibat (Opsional)'))) {
        const mahasiswa = ctx.mahasiswa.byNim.get(nim);
        if (!mahasiswa) issues.push({ column: 'NIM Mahasiswa Terlibat (Opsional)', value: nim, message: `NIM "${nim}" tidak ditemukan pada Master Mahasiswa.` });
        else mahasiswaIds.add(mahasiswa.id);
      }

      const jenisHibahLabel = parseImportCells.requiredText(raw, 'Jenis Hibah Penelitian', issues);
      const jenisHibah = jenisHibahLabel ? ctx.refOptions.labelMapByType.jenis_hibah.get(jenisHibahLabel.toLowerCase()) : undefined;
      if (jenisHibahLabel && !jenisHibah) issues.push({ column: 'Jenis Hibah Penelitian', value: jenisHibahLabel, message: 'Jenis Hibah Penelitian tidak ditemukan pada daftar referensi.' });

      const sumberRaw = parseImportCells.requiredText(raw, 'Sumber', issues);
      const sumberLingkup = sumberRaw ? matchEnumValue(sumberRaw, LINGKUP_VALUES) : null;
      if (sumberRaw && !sumberLingkup) issues.push({ column: 'Sumber', value: sumberRaw, message: 'Sumber harus L, N, atau I.' });

      const durasiTahun = parseImportCells.nonNegInt(raw, 'Durasi (Tahun)', issues, { required: true, min: 1 });
      const amountTs2 = parseImportCells.rupiah(raw, 'Pendanaan TS-2 (Rp)', issues);
      const amountTs1 = parseImportCells.rupiah(raw, 'Pendanaan TS-1 (Rp)', issues);
      const amountTs = parseImportCells.rupiah(raw, 'Pendanaan TS (Rp)', issues);
      if (amountTs2 === null && amountTs1 === null && amountTs === null) {
        issues.push({ column: 'Pendanaan TS (Rp)', value: '', message: 'Isi pendanaan untuk minimal satu tahun (TS-2, TS-1, atau TS).' });
      }

      if (issues.length > 0 || !ketua || !jenisHibah || !sumberLingkup) return { row: rowNumber, outcome: 'error', issues };

      return {
        row: rowNumber,
        outcome: 'valid',
        data: {
          judul,
          ketuaDosenId: ketua.id,
          anggotaDosenIds: [...anggotaIds],
          mahasiswaIds: [...mahasiswaIds],
          jenisHibahId: jenisHibah.id,
          sumberLingkup,
          durasiTahun,
          amountTs2,
          amountTs1,
          amountTs,
        },
        issues: [],
      };
    },
    commitRow: async (tx, actor, row, ctx) => {
      const period = ctx.period!;
      const fields = row.result.data as {
        judul: string;
        ketuaDosenId: string;
        anggotaDosenIds: string[];
        mahasiswaIds: string[];
        jenisHibahId: string;
        sumberLingkup: 'L' | 'N' | 'I';
        durasiTahun: number | null;
        amountTs2: number | null;
        amountTs1: number | null;
        amountTs: number | null;
      };

      const [created] = await tx
        .insert(tridharmaTable)
        .values({
          prodiId: ctx.prodiId,
          kind: 'penelitian',
          judul: fields.judul,
          jenisHibahId: fields.jenisHibahId,
          sumberLingkup: fields.sumberLingkup,
          durasiTahun: fields.durasiTahun,
          ownerDosenId: fields.ketuaDosenId,
          status: 'draft',
          createdBy: actor.id,
          updatedBy: actor.id,
        })
        .returning({ id: tridharmaTable.id });
      const tridharmaId = created!.id;

      await tx.insert(tridharmaDosenTable).values({ tridharmaId, dosenId: fields.ketuaDosenId, peran: 'ketua' });
      for (const dosenId of fields.anggotaDosenIds) {
        await tx.insert(tridharmaDosenTable).values({ tridharmaId, dosenId, peran: 'anggota' });
      }
      for (const mahasiswaId of fields.mahasiswaIds) {
        await tx.insert(tridharmaMahasiswaTable).values({ tridharmaId, mahasiswaId });
      }

      const yearPairs: Array<[string, number | null]> = [
        [period.ts2.id, fields.amountTs2],
        [period.ts1.id, fields.amountTs1],
        [period.ts.id, fields.amountTs],
      ];
      for (const [academicYearId, amountRp] of yearPairs) {
        if (amountRp === null) continue;
        await tx.insert(tridharmaDanaTable).values({ tridharmaId, academicYearId, amountRp });
      }

      return 'inserted';
    },
  };

  const spec3a3: TableImportSpec = {
    key: '3a3',
    entityType: 'pengembangan_dtpr',
    requiresOpenPeriod: true,
    tableCodes: ['3.A.3'],
    sheetName: 'Tabel 3.A.3',
    filename: 'Templat Impor Tabel 3.A.3 - Pengembangan DTPR.xlsx',
    columns: [
      { header: 'NIDN DTPR', required: true, description: 'NIDN dosen (harus terdaftar di Master Dosen).', dropdown: (ctx) => ctx.dosen.all.map((item) => item.nidn), width: 20 },
      { header: 'Jenis Pengembangan DTPR', required: true, description: 'Jenis pengembangan sesuai daftar referensi.', dropdown: (ctx) => ctx.refOptions.byType.jenis_pengembangan_dtpr.map((item) => item.label), width: 30 },
      {
        header: 'Tahun Akademik',
        required: true,
        description: 'TS-2, TS-1, atau TS (boleh juga format tahun akademik, mis. 2025/2026).',
        dropdown: (ctx) => (ctx.period ? [ctx.period.ts2, ctx.period.ts1, ctx.period.ts].map((year) => year.label) : ['TS-2', 'TS-1', 'TS']),
        width: 16,
      },
      { header: 'Keterangan (Opsional)', description: 'Keterangan internal, mis. nama program.', width: 30 },
    ],
    sampleRows: (ctx) => {
      const dosen1 = ctx.dosen.all[0];
      const dosen2 = ctx.dosen.all[1];
      const jenis = ctx.refOptions.byType.jenis_pengembangan_dtpr[0]?.label ?? 'Tugas Belajar';
      return [
        [dosen1?.nidn ?? '198001012010121001', jenis, 'TS', '[Nama program]'],
        [dosen2?.nidn ?? '198002022010122002', jenis, 'TS-1', ''],
      ];
    },
    instructions: ['Setiap (Jenis, DTPR, Tahun) harus unik agar tidak dicatat berulang saat diajukan.'],
    validateRow: (raw, rowNumber, ctx) => {
      const issues: ImportIssue[] = [];
      const nidn = parseImportCells.requiredText(raw, 'NIDN DTPR', issues);
      const dosen = nidn ? ctx.dosen.byNidn.get(nidn) : undefined;
      if (nidn && !dosen) issues.push({ column: 'NIDN DTPR', value: nidn, message: `NIDN "${nidn}" tidak ditemukan pada Master Dosen.` });

      const jenisLabel = parseImportCells.requiredText(raw, 'Jenis Pengembangan DTPR', issues);
      const jenis = jenisLabel ? ctx.refOptions.labelMapByType.jenis_pengembangan_dtpr.get(jenisLabel.toLowerCase()) : undefined;
      if (jenisLabel && !jenis) issues.push({ column: 'Jenis Pengembangan DTPR', value: jenisLabel, message: 'Jenis Pengembangan DTPR tidak ditemukan pada daftar referensi.' });

      const yearRaw = parseImportCells.requiredText(raw, 'Tahun Akademik', issues);
      const resolvedYear = yearRaw && ctx.period ? resolveImportYear(yearRaw, ctx.period, 'ts2_ts') : null;
      if (yearRaw && !resolvedYear) issues.push({ column: 'Tahun Akademik', value: yearRaw, message: 'Tahun Akademik harus TS-2, TS-1, atau TS pada periode aktif.' });

      const keterangan = parseImportCells.optionalText(raw, 'Keterangan (Opsional)');

      if (issues.length > 0 || !dosen || !jenis || !resolvedYear) return { row: rowNumber, outcome: 'error', issues };

      return { row: rowNumber, outcome: 'valid', data: { dosenId: dosen.id, jenisId: jenis.id, academicYearId: resolvedYear.id, keterangan }, issues: [] };
    },
    commitRow: async (tx, actor, row, ctx) => {
      const fields = row.result.data as { dosenId: string; jenisId: string; academicYearId: string; keterangan: string | null };
      await tx.insert(pengembanganDtprTable).values({
        prodiId: ctx.prodiId,
        dosenId: fields.dosenId,
        jenisId: fields.jenisId,
        academicYearId: fields.academicYearId,
        keterangan: fields.keterangan,
        ownerDosenId: fields.dosenId,
        status: 'draft',
        createdBy: actor.id,
        updatedBy: actor.id,
      });
      return 'inserted';
    },
  };

  const spec3c1: TableImportSpec = {
    key: '3c1',
    entityType: 'kerjasama',
    requiresOpenPeriod: true,
    tableCodes: ['3.C.1'],
    sheetName: 'Tabel 3.C.1',
    filename: 'Templat Impor Tabel 3.C.1 - Kerjasama Penelitian.xlsx',
    columns: [
      { header: 'Judul Kerjasama', required: true, description: 'Judul kerjasama (maks. 500 karakter).', width: 40 },
      { header: 'Mitra Kerja Sama', required: true, description: 'Nama mitra (harus terdaftar di Master Mitra).', dropdown: (ctx) => ctx.mitra.all.map((item) => item.nama), width: 30 },
      { header: 'NIDN Penanggung Jawab (Opsional)', description: 'NIDN DTPR penanggung jawab; kosongkan untuk kerjasama milik Prodi.', width: 28 },
      { header: 'Sumber', required: true, description: 'L = Lokal/Wilayah, N = Nasional, I = Internasional.', dropdown: [...LINGKUP_VALUES], width: 12 },
      { header: 'Durasi (Tahun)', required: true, description: 'Durasi kerjasama dalam tahun (bilangan bulat >= 1).', width: 16 },
      { header: 'Pendanaan TS-2 (Rp)', description: 'Nominal rupiah penuh untuk TS-2 (kosongkan jika tidak ada).', width: 20 },
      { header: 'Pendanaan TS-1 (Rp)', description: 'Nominal rupiah penuh untuk TS-1 (kosongkan jika tidak ada).', width: 20 },
      { header: 'Pendanaan TS (Rp)', description: 'Nominal rupiah penuh untuk TS (kosongkan jika tidak ada).', width: 20 },
    ],
    sampleRows: (ctx) => {
      const mitra = ctx.mitra.all[0]?.nama ?? '[Nama Mitra]';
      const dosen = ctx.dosen.all[0]?.nidn ?? '';
      return [
        ['[Judul Kerjasama Penelitian 1]', mitra, dosen, 'N', 2, 20000000, 25000000, 30000000],
        ['[Judul Kerjasama Penelitian 2]', mitra, '', 'L', 1, 10000000, 0, 0],
      ];
    },
    instructions: [
      'Kosongkan NIDN Penanggung Jawab agar kerjasama tercatat sebagai milik Prodi.',
      'Isi pendanaan untuk minimal salah satu dari TS-2, TS-1, atau TS (0 diperbolehkan).',
    ],
    validateRow: (raw, rowNumber, ctx) => {
      const issues: ImportIssue[] = [];
      const judul = parseImportCells.requiredText(raw, 'Judul Kerjasama', issues);

      const mitraLabel = parseImportCells.requiredText(raw, 'Mitra Kerja Sama', issues);
      const mitra = mitraLabel ? ctx.mitra.byNama.get(mitraLabel.toLowerCase()) : undefined;
      if (mitraLabel && !mitra) issues.push({ column: 'Mitra Kerja Sama', value: mitraLabel, message: 'Mitra Kerja Sama tidak ditemukan pada Master Mitra.' });

      const penanggungNidn = parseImportCells.optionalText(raw, 'NIDN Penanggung Jawab (Opsional)');
      let penanggungDosenId: string | null = null;
      if (penanggungNidn) {
        const dosen = ctx.dosen.byNidn.get(penanggungNidn);
        if (!dosen) issues.push({ column: 'NIDN Penanggung Jawab (Opsional)', value: penanggungNidn, message: `NIDN "${penanggungNidn}" tidak ditemukan pada Master Dosen.` });
        else penanggungDosenId = dosen.id;
      }

      const sumberRaw = parseImportCells.requiredText(raw, 'Sumber', issues);
      const sumberLingkup = sumberRaw ? matchEnumValue(sumberRaw, LINGKUP_VALUES) : null;
      if (sumberRaw && !sumberLingkup) issues.push({ column: 'Sumber', value: sumberRaw, message: 'Sumber harus L, N, atau I.' });

      const durasiTahun = parseImportCells.nonNegInt(raw, 'Durasi (Tahun)', issues, { required: true, min: 1 });
      const amountTs2 = parseImportCells.rupiah(raw, 'Pendanaan TS-2 (Rp)', issues);
      const amountTs1 = parseImportCells.rupiah(raw, 'Pendanaan TS-1 (Rp)', issues);
      const amountTs = parseImportCells.rupiah(raw, 'Pendanaan TS (Rp)', issues);
      if (amountTs2 === null && amountTs1 === null && amountTs === null) {
        issues.push({ column: 'Pendanaan TS (Rp)', value: '', message: 'Isi pendanaan untuk minimal satu tahun (TS-2, TS-1, atau TS).' });
      }

      if (issues.length > 0 || !mitra || !sumberLingkup) return { row: rowNumber, outcome: 'error', issues };

      return {
        row: rowNumber,
        outcome: 'valid',
        data: { judul, mitraId: mitra.id, penanggungDosenId, sumberLingkup, durasiTahun, amountTs2, amountTs1, amountTs },
        issues: [],
      };
    },
    commitRow: async (tx, actor, row, ctx) => {
      const period = ctx.period!;
      const fields = row.result.data as {
        judul: string;
        mitraId: string;
        penanggungDosenId: string | null;
        sumberLingkup: 'L' | 'N' | 'I';
        durasiTahun: number | null;
        amountTs2: number | null;
        amountTs1: number | null;
        amountTs: number | null;
      };

      const [created] = await tx
        .insert(kerjasamaTable)
        .values({
          prodiId: ctx.prodiId,
          kind: 'penelitian',
          judul: fields.judul,
          mitraId: fields.mitraId,
          sumberLingkup: fields.sumberLingkup,
          durasiTahun: fields.durasiTahun,
          ownerDosenId: fields.penanggungDosenId,
          status: 'draft',
          createdBy: actor.id,
          updatedBy: actor.id,
        })
        .returning({ id: kerjasamaTable.id });
      const kerjasamaId = created!.id;

      const yearPairs: Array<[string, number | null]> = [
        [period.ts2.id, fields.amountTs2],
        [period.ts1.id, fields.amountTs1],
        [period.ts.id, fields.amountTs],
      ];
      for (const [academicYearId, amountRp] of yearPairs) {
        if (amountRp === null) continue;
        await tx.insert(kerjasamaDanaTable).values({ kerjasamaId, academicYearId, amountRp });
      }

      return 'inserted';
    },
  };

  const spec3c2: TableImportSpec = {
    key: '3c2',
    entityType: 'publikasi',
    requiresOpenPeriod: true,
    tableCodes: ['3.C.2'],
    sheetName: 'Tabel 3.C.2',
    filename: 'Templat Impor Tabel 3.C.2 - Publikasi Penelitian.xlsx',
    columns: [
      { header: 'NIDN DTPR', required: true, description: 'NIDN penulis (harus terdaftar di Master Dosen).', dropdown: (ctx) => ctx.dosen.all.map((item) => item.nidn), width: 20 },
      { header: 'Judul Publikasi', required: true, description: 'Judul publikasi (maks. 500 karakter).', width: 40 },
      { header: 'Jenis Publikasi', required: true, description: 'IB, I, S1, S2, S3, S4, atau T.', dropdown: [...JENIS_PUBLIKASI_VALUES], width: 16 },
      {
        header: 'Tahun Terbit',
        required: true,
        description: 'TS-2, TS-1, atau TS (boleh juga format tahun akademik).',
        dropdown: (ctx) => (ctx.period ? [ctx.period.ts2, ctx.period.ts1, ctx.period.ts].map((year) => year.label) : ['TS-2', 'TS-1', 'TS']),
        width: 14,
      },
      { header: 'Judul Penelitian Terkait (Opsional)', description: 'Judul penelitian pada Tabel 3.A.2 yang terkait (opsional).', width: 36 },
      { header: 'URL / DOI (Opsional)', description: 'Tautan atau DOI publikasi (opsional, tidak diekspor).', width: 30 },
    ],
    sampleRows: (ctx) => {
      const dosen1 = ctx.dosen.all[0];
      const dosen2 = ctx.dosen.all[1];
      return [
        [dosen1?.nidn ?? '198001012010121001', '[Judul Publikasi 1]', 'S3', 'TS', '', ''],
        [dosen2?.nidn ?? '198002022010122002', '[Judul Publikasi 2]', 'IB', 'TS-1', '', ''],
      ];
    },
    instructions: ['"Judul Penelitian Terkait" harus sama persis (tidak membedakan huruf besar/kecil) dengan judul pada Tabel 3.A.2 jika diisi.'],
    validateRow: (raw, rowNumber, ctx) => {
      const issues: ImportIssue[] = [];
      const nidn = parseImportCells.requiredText(raw, 'NIDN DTPR', issues);
      const dosen = nidn ? ctx.dosen.byNidn.get(nidn) : undefined;
      if (nidn && !dosen) issues.push({ column: 'NIDN DTPR', value: nidn, message: `NIDN "${nidn}" tidak ditemukan pada Master Dosen.` });

      const judul = parseImportCells.requiredText(raw, 'Judul Publikasi', issues);

      const jenisRaw = parseImportCells.requiredText(raw, 'Jenis Publikasi', issues);
      const jenis = jenisRaw ? matchEnumValue(jenisRaw, JENIS_PUBLIKASI_VALUES) : null;
      if (jenisRaw && !jenis) issues.push({ column: 'Jenis Publikasi', value: jenisRaw, message: 'Jenis Publikasi harus IB, I, S1, S2, S3, S4, atau T.' });

      const yearRaw = parseImportCells.requiredText(raw, 'Tahun Terbit', issues);
      const resolvedYear = yearRaw && ctx.period ? resolveImportYear(yearRaw, ctx.period, 'ts2_ts') : null;
      if (yearRaw && !resolvedYear) issues.push({ column: 'Tahun Terbit', value: yearRaw, message: 'Tahun Terbit harus TS-2, TS-1, atau TS pada periode aktif.' });

      const penelitianLabel = parseImportCells.optionalText(raw, 'Judul Penelitian Terkait (Opsional)');
      let tridharmaId: string | null = null;
      if (penelitianLabel) {
        const penelitian = ctx.tridharma.byKindAndJudul.get(`penelitian::${penelitianLabel.toLowerCase()}`);
        if (!penelitian) issues.push({ column: 'Judul Penelitian Terkait (Opsional)', value: penelitianLabel, message: 'Penelitian terkait tidak ditemukan pada Tabel 3.A.2.' });
        else tridharmaId = penelitian.id;
      }
      const urlDoi = parseImportCells.optionalText(raw, 'URL / DOI (Opsional)');

      if (issues.length > 0 || !dosen || !jenis || !resolvedYear) return { row: rowNumber, outcome: 'error', issues };

      return { row: rowNumber, outcome: 'valid', data: { dosenId: dosen.id, judul, jenis, academicYearId: resolvedYear.id, tridharmaId, urlDoi }, issues: [] };
    },
    commitRow: async (tx, actor, row, ctx) => {
      const fields = row.result.data as { dosenId: string; judul: string; jenis: string; academicYearId: string; tridharmaId: string | null; urlDoi: string | null };
      await tx.insert(publikasiTable).values({
        prodiId: ctx.prodiId,
        dosenId: fields.dosenId,
        judul: fields.judul,
        jenis: fields.jenis as 'IB' | 'I' | 'S1' | 'S2' | 'S3' | 'S4' | 'T',
        academicYearId: fields.academicYearId,
        tridharmaId: fields.tridharmaId,
        urlDoi: fields.urlDoi,
        ownerDosenId: fields.dosenId,
        status: 'draft',
        createdBy: actor.id,
        updatedBy: actor.id,
      });
      return 'inserted';
    },
  };

  const spec3c3: TableImportSpec = {
    key: '3c3',
    entityType: 'hki',
    requiresOpenPeriod: true,
    tableCodes: ['3.C.3'],
    sheetName: 'Tabel 3.C.3',
    filename: 'Templat Impor Tabel 3.C.3 - HKI Penelitian.xlsx',
    columns: [
      { header: 'Judul', required: true, description: 'Judul HKI (maks. 500 karakter).', width: 40 },
      { header: 'Jenis HKI', required: true, description: 'Jenis HKI sesuai daftar referensi.', dropdown: (ctx) => ctx.refOptions.byType.jenis_hki.map((item) => item.label), width: 26 },
      { header: 'NIDN DTPR', required: true, description: 'NIDN pemegang HKI (harus terdaftar di Master Dosen).', dropdown: (ctx) => ctx.dosen.all.map((item) => item.nidn), width: 20 },
      {
        header: 'Tahun Perolehan',
        required: true,
        description: 'TS-2, TS-1, atau TS (boleh juga format tahun akademik).',
        dropdown: (ctx) => (ctx.period ? [ctx.period.ts2, ctx.period.ts1, ctx.period.ts].map((year) => year.label) : ['TS-2', 'TS-1', 'TS']),
        width: 16,
      },
      { header: 'Judul Penelitian Terkait (Opsional)', description: 'Judul penelitian pada Tabel 3.A.2 yang terkait (opsional).', width: 36 },
    ],
    sampleRows: (ctx) => {
      const jenis = ctx.refOptions.byType.jenis_hki[0]?.label ?? 'Hak Cipta';
      const dosen1 = ctx.dosen.all[0];
      const dosen2 = ctx.dosen.all[1];
      return [
        ['[Judul HKI 1]', jenis, dosen1?.nidn ?? '198001012010121001', 'TS', ''],
        ['[Judul HKI 2]', jenis, dosen2?.nidn ?? '198002022010122002', 'TS-1', ''],
      ];
    },
    instructions: ['"Judul Penelitian Terkait" harus sama persis (tidak membedakan huruf besar/kecil) dengan judul pada Tabel 3.A.2 jika diisi.'],
    validateRow: (raw, rowNumber, ctx) => {
      const issues: ImportIssue[] = [];
      const judul = parseImportCells.requiredText(raw, 'Judul', issues);

      const jenisLabel = parseImportCells.requiredText(raw, 'Jenis HKI', issues);
      const jenis = jenisLabel ? ctx.refOptions.labelMapByType.jenis_hki.get(jenisLabel.toLowerCase()) : undefined;
      if (jenisLabel && !jenis) issues.push({ column: 'Jenis HKI', value: jenisLabel, message: 'Jenis HKI tidak ditemukan pada daftar referensi.' });

      const nidn = parseImportCells.requiredText(raw, 'NIDN DTPR', issues);
      const dosen = nidn ? ctx.dosen.byNidn.get(nidn) : undefined;
      if (nidn && !dosen) issues.push({ column: 'NIDN DTPR', value: nidn, message: `NIDN "${nidn}" tidak ditemukan pada Master Dosen.` });

      const yearRaw = parseImportCells.requiredText(raw, 'Tahun Perolehan', issues);
      const resolvedYear = yearRaw && ctx.period ? resolveImportYear(yearRaw, ctx.period, 'ts2_ts') : null;
      if (yearRaw && !resolvedYear) issues.push({ column: 'Tahun Perolehan', value: yearRaw, message: 'Tahun Perolehan harus TS-2, TS-1, atau TS pada periode aktif.' });

      const penelitianLabel = parseImportCells.optionalText(raw, 'Judul Penelitian Terkait (Opsional)');
      let tridharmaId: string | null = null;
      if (penelitianLabel) {
        const penelitian = ctx.tridharma.byKindAndJudul.get(`penelitian::${penelitianLabel.toLowerCase()}`);
        if (!penelitian) issues.push({ column: 'Judul Penelitian Terkait (Opsional)', value: penelitianLabel, message: 'Penelitian terkait tidak ditemukan pada Tabel 3.A.2.' });
        else tridharmaId = penelitian.id;
      }

      if (issues.length > 0 || !jenis || !dosen || !resolvedYear) return { row: rowNumber, outcome: 'error', issues };

      return { row: rowNumber, outcome: 'valid', data: { judul, jenisId: jenis.id, dosenId: dosen.id, academicYearId: resolvedYear.id, tridharmaId }, issues: [] };
    },
    commitRow: async (tx, actor, row, ctx) => {
      const fields = row.result.data as { judul: string; jenisId: string; dosenId: string; academicYearId: string; tridharmaId: string | null };
      await tx.insert(hkiTable).values({
        prodiId: ctx.prodiId,
        kind: 'penelitian',
        judul: fields.judul,
        jenisId: fields.jenisId,
        dosenId: fields.dosenId,
        academicYearId: fields.academicYearId,
        tridharmaId: fields.tridharmaId,
        ownerDosenId: fields.dosenId,
        status: 'draft',
        createdBy: actor.id,
        updatedBy: actor.id,
      });
      return 'inserted';
    },
  };

  return [spec3a1, spec3a2, spec3a3, spec3c1, spec3c2, spec3c3];
}
