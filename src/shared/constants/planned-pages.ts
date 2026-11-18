/**
 * Pages that TRD §5 specifies but that are not built yet, keyed by URL.
 *
 * The catch-all route uses this to tell "planned, not built yet" apart from a genuine 404.
 * Delete a page's entry in the phase that builds it — its real `page.tsx` takes precedence over
 * the catch-all either way, so a stale entry is invisible rather than harmful, but leaving one
 * behind makes this list lie about what is finished.
 */
export type PlannedPage = { title: string; group: string; phase: number; sprint: string };

export const plannedPages: Record<string, PlannedPage> = {
  '/identitas/pengusul': { title: 'Identitas Pengusul', group: 'Identitas', phase: 7, sprint: 'S1' },
  '/identitas/tim-penyusun': { title: 'Identitas Tim Penyusun', group: 'Identitas', phase: 7, sprint: 'S1' },

  '/kriteria-1/struktur-organisasi': { title: 'Gambar 1.A Struktur Organisasi', group: '1. Budaya Mutu', phase: 8, sprint: 'S2' },
  '/kriteria-1/pimpinan-unit': { title: 'Tabel 1.A.1 Pimpinan Unit', group: '1. Budaya Mutu', phase: 8, sprint: 'S2' },
  '/kriteria-1/sumber-dana': { title: 'Tabel 1.A.2 Sumber Dana', group: '1. Budaya Mutu', phase: 8, sprint: 'S2' },
  '/kriteria-1/penggunaan-dana': { title: 'Tabel 1.A.3 Penggunaan Dana', group: '1. Budaya Mutu', phase: 8, sprint: 'S2' },
  '/kriteria-1/ewmp': { title: 'Tabel 1.A.4 EWMP', group: '1. Budaya Mutu', phase: 8, sprint: 'S2' },
  '/kriteria-1/kualifikasi-tendik': { title: 'Tabel 1.A.5 Kualifikasi Tendik', group: '1. Budaya Mutu', phase: 8, sprint: 'S2' },
  '/kriteria-1/unit-spmi': { title: 'Tabel 1.B Unit SPMI', group: '1. Budaya Mutu', phase: 8, sprint: 'S2' },
  '/kriteria-1/pratinjau': { title: 'Pratinjau Kriteria 1', group: '1. Budaya Mutu', phase: 8, sprint: 'S2' },

  '/kriteria-2/data-mahasiswa': { title: 'Tabel 2.A.1 Data Mahasiswa', group: '2. Relevansi Pendidikan', phase: 9, sprint: 'S3' },
  '/kriteria-2/asal-mahasiswa': { title: 'Tabel 2.A.2 Asal Mahasiswa', group: '2. Relevansi Pendidikan', phase: 9, sprint: 'S3' },
  '/kriteria-2/kondisi-mahasiswa': { title: 'Tabel 2.A.3 Kondisi Mahasiswa', group: '2. Relevansi Pendidikan', phase: 9, sprint: 'S3' },
  '/kriteria-2/isi-pembelajaran': { title: 'Tabel 2.B.1 Isi Pembelajaran', group: '2. Relevansi Pendidikan', phase: 10, sprint: 'S3' },
  '/kriteria-2/pemetaan-cpl-pl': { title: 'Tabel 2.B.2 Pemetaan CPL–PL', group: '2. Relevansi Pendidikan', phase: 10, sprint: 'S3' },
  '/kriteria-2/peta-pemenuhan-cpl': { title: 'Tabel 2.B.3 Peta Pemenuhan CPL', group: '2. Relevansi Pendidikan', phase: 10, sprint: 'S3' },
  '/kriteria-2/data-lulusan': { title: 'Tabel 2.B.4 & 2.B.5 Data Lulusan', group: '2. Relevansi Pendidikan', phase: 11, sprint: 'S3' },
  '/kriteria-2/kepuasan-pengguna': { title: 'Tabel 2.B.6 Kepuasan Pengguna', group: '2. Relevansi Pendidikan', phase: 11, sprint: 'S3' },
  '/kriteria-2/fleksibilitas-pembelajaran': { title: 'Tabel 2.C Fleksibilitas Pembelajaran', group: '2. Relevansi Pendidikan', phase: 11, sprint: 'S3' },
  '/kriteria-2/rekognisi-lulusan': { title: 'Tabel 2.D Rekognisi Lulusan', group: '2. Relevansi Pendidikan', phase: 11, sprint: 'S3' },
  '/kriteria-2/pratinjau': { title: 'Pratinjau Kriteria 2', group: '2. Relevansi Pendidikan', phase: 11, sprint: 'S3' },

  '/kriteria-3/sarana-penelitian': { title: 'Tabel 3.A.1 Sarana Penelitian', group: '3. Relevansi Penelitian', phase: 12, sprint: 'S4' },
  '/kriteria-3/penelitian': { title: 'Tabel 3.A.2 Penelitian', group: '3. Relevansi Penelitian', phase: 12, sprint: 'S4' },
  '/kriteria-3/pengembangan-dtpr': { title: 'Tabel 3.A.3 Pengembangan DTPR', group: '3. Relevansi Penelitian', phase: 12, sprint: 'S4' },
  '/kriteria-3/kerjasama-penelitian': { title: 'Tabel 3.C.1 Kerjasama Penelitian', group: '3. Relevansi Penelitian', phase: 12, sprint: 'S4' },
  '/kriteria-3/publikasi': { title: 'Tabel 3.C.2 Publikasi', group: '3. Relevansi Penelitian', phase: 12, sprint: 'S4' },
  '/kriteria-3/hki-penelitian': { title: 'Tabel 3.C.3 HKI Penelitian', group: '3. Relevansi Penelitian', phase: 12, sprint: 'S4' },
  '/kriteria-3/pratinjau': { title: 'Pratinjau Kriteria 3', group: '3. Relevansi Penelitian', phase: 12, sprint: 'S4' },

  '/kriteria-4/sarana-pkm': { title: 'Tabel 4.A.1 Sarana PkM', group: '4. Relevansi PkM', phase: 13, sprint: 'S4' },
  '/kriteria-4/pkm': { title: 'Tabel 4.A.2 PkM', group: '4. Relevansi PkM', phase: 13, sprint: 'S4' },
  '/kriteria-4/kerjasama-pkm': { title: 'Tabel 4.C.1 Kerjasama PkM', group: '4. Relevansi PkM', phase: 13, sprint: 'S4' },
  '/kriteria-4/diseminasi-pkm': { title: 'Tabel 4.C.2 Diseminasi PkM', group: '4. Relevansi PkM', phase: 13, sprint: 'S4' },
  '/kriteria-4/hki-pkm': { title: 'Tabel 4.C.3 HKI PkM', group: '4. Relevansi PkM', phase: 13, sprint: 'S4' },
  '/kriteria-4/pratinjau': { title: 'Pratinjau Kriteria 4', group: '4. Relevansi PkM', phase: 13, sprint: 'S4' },

  '/kriteria-5/tata-kelola': { title: 'Tabel 5.1 Tata Kelola', group: '5. Akuntabilitas', phase: 14, sprint: 'S5' },
  '/kriteria-5/sarana-pendidikan': { title: 'Tabel 5.2 Sarana Pendidikan', group: '5. Akuntabilitas', phase: 14, sprint: 'S5' },
  '/kriteria-5/pratinjau': { title: 'Pratinjau Kriteria 5', group: '5. Akuntabilitas', phase: 14, sprint: 'S5' },

  '/kriteria-6/visi-misi': { title: 'Tabel 6 Visi Misi', group: '6. Diferensiasi Misi', phase: 14, sprint: 'S5' },
  '/kriteria-6/pratinjau': { title: 'Pratinjau Kriteria 6', group: '6. Diferensiasi Misi', phase: 14, sprint: 'S5' },

  '/verifikasi': { title: 'Verifikasi', group: 'Verifikasi', phase: 6, sprint: 'S1' },
  '/ekspor': { title: 'Pratinjau & Ekspor LKPS', group: 'Laporan', phase: 16, sprint: 'S6' },
};
