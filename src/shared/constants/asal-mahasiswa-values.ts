/**
 * Tabel 2.A.2's "Asal Mahasiswa" select (PRD §8.12): a fixed six-value instrument enum, not a
 * `ref_option` category — nothing in PRD §13's reference lists names it, so `AsalMahasiswaForm`'s
 * select reads this constant directly, the same shape as `spmiUnitLevelValues` for Tabel 1.B.
 * Order is also the category order of PRD §8.12's compiled rows.
 */
export const asalMahasiswaValues = [
  { value: 'kota_sama', label: 'Kota/Kab sama dengan PS' },
  { value: 'kota_lain', label: 'Kota/Kabupaten Lain' },
  { value: 'provinsi_lain', label: 'Provinsi Lain' },
  { value: 'negara_lain', label: 'Negara Lain' },
  { value: 'afirmasi', label: 'Afirmasi' },
  { value: 'kebutuhan_khusus', label: 'Berkebutuhan Khusus' },
] as const;

export type AsalMahasiswa = (typeof asalMahasiswaValues)[number]['value'];
