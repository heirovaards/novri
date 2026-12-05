/**
 * The seven fixed "Jenis Kemampuan" rows of Tabel 2.B.6 (PRD §8.18), in instrument order. The
 * form, `table-2b6-kepuasan-pengguna.compiler.ts` and the seed all need this exact order and these
 * exact labels — kept in one place so they cannot drift apart. `kepuasan_item.kemampuan` stores
 * one of these strings verbatim, by elimination rather than a foreign key, since the set is fixed
 * by the instrument and never edited by a user.
 */
export const kemampuanLulusanOptions = [
  'Kerjasama Tim',
  'Keahlian di Bidang Prodi',
  'Kemampuan Berbahasa Asing (Inggris)',
  'Kemampuan Berkomunikasi',
  'Pengembangan Diri',
  'Kepemimpinan',
  'Etos Kerja',
] as const;
