export type RefOptionType =
  | 'peringkat_akreditasi'
  | 'jabatan_struktural'
  | 'sumber_dana'
  | 'penggunaan_dana'
  | 'jenis_tendik'
  | 'bentuk_pembelajaran'
  | 'sumber_rekognisi'
  | 'jenis_hibah'
  | 'jenis_hki'
  | 'jenis_pengembangan_dtpr'
  | 'jenis_tata_kelola'
  | 'jenis_mitra';

export const refOptionTypeLabels: Record<RefOptionType, string> = {
  peringkat_akreditasi: 'Peringkat Akreditasi',
  jabatan_struktural: 'Jabatan Struktural',
  sumber_dana: 'Sumber Dana',
  penggunaan_dana: 'Penggunaan Dana',
  jenis_tendik: 'Jenis Tenaga Kependidikan',
  bentuk_pembelajaran: 'Bentuk Pembelajaran',
  sumber_rekognisi: 'Sumber Rekognisi',
  jenis_hibah: 'Jenis Hibah',
  jenis_hki: 'Jenis HKI',
  jenis_pengembangan_dtpr: 'Jenis Pengembangan DTPR',
  jenis_tata_kelola: 'Jenis Tata Kelola',
  jenis_mitra: 'Jenis Mitra',
};
