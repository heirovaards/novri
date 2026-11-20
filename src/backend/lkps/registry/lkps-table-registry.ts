import { eq } from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';
import type { EntityType } from '@shared/types/entity-type.type';
import { danaTable } from '../../db/tables/dana.table';
import { hkiTable } from '../../db/tables/hki.table';
import { kerjasamaTable } from '../../db/tables/kerjasama.table';
import { prasaranaTable } from '../../db/tables/prasarana.table';
import { tridharmaTable } from '../../db/tables/tridharma.table';

/**
 * One official table of the instrument.
 *
 * `title` is the bare title as PRD §8.35 writes it, without the "Tabel <code>" prefix: the code
 * is already its own field, so a renderer composes the instrument's heading from both rather
 * than storing the same words twice.
 *
 * `rowFilter` is a Drizzle condition, not a predicate, because several entities feed more than
 * one table (`dana` feeds 1.A.2 and 1.A.3, `prasarana` feeds 3.A.1, 4.A.1 and 5.2) and the status
 * counts and the verification queue have to narrow those rows inside the database. The reverse
 * direction — which tables one row feeds — is `EntityConfig.tableCodes(row)`.
 */
export type LkpsTableDefinition = {
  code: string;
  slug: string;
  criterion: 1 | 2 | 3 | 4 | 5 | 6;
  title: string;
  inputType: 'E' | 'Y' | 'S' | 'M' | 'D';
  entityType: EntityType;
  rowFilter?: SQL;
  evidence: 'required' | 'optional' | 'none';
  route: string;
};

export const lkpsTableRegistry: LkpsTableDefinition[] = [
  // Criterion 1 — Budaya Mutu
  { code: '1.A.1', slug: '1a1', criterion: 1, title: 'Pimpinan dan Tupoksi UPPS dan PS', inputType: 'E', entityType: 'pimpinan_unit', evidence: 'optional', route: '/kriteria-1/pimpinan-unit' },
  { code: '1.A.2', slug: '1a2', criterion: 1, title: 'Sumber Pendanaan UPPS/PS', inputType: 'E', entityType: 'dana', rowFilter: eq(danaTable.kind, 'sumber'), evidence: 'required', route: '/kriteria-1/sumber-dana' },
  { code: '1.A.3', slug: '1a3', criterion: 1, title: 'Penggunaan Dana UPPS/PS', inputType: 'E', entityType: 'dana', rowFilter: eq(danaTable.kind, 'penggunaan'), evidence: 'required', route: '/kriteria-1/penggunaan-dana' },
  { code: '1.A.4', slug: '1a4', criterion: 1, title: 'Rata-rata Beban DTPR per semester (EWMP) pada TS', inputType: 'E', entityType: 'ewmp', evidence: 'optional', route: '/kriteria-1/ewmp' },
  { code: '1.A.5', slug: '1a5', criterion: 1, title: 'Kualifikasi Tenaga Kependidikan', inputType: 'E', entityType: 'tendik_kualifikasi', evidence: 'optional', route: '/kriteria-1/kualifikasi-tendik' },
  { code: '1.B', slug: '1b', criterion: 1, title: 'Unit SPMI dan SDM', inputType: 'E', entityType: 'spmi_unit', evidence: 'required', route: '/kriteria-1/unit-spmi' },

  // Criterion 2 — Relevansi Pendidikan
  { code: '2.A.1', slug: '2a1', criterion: 2, title: 'Data Mahasiswa', inputType: 'Y', entityType: 'mhs_data', evidence: 'optional', route: '/kriteria-2/data-mahasiswa' },
  { code: '2.A.2', slug: '2a2', criterion: 2, title: 'Keragaman Asal Mahasiswa', inputType: 'E', entityType: 'mhs_asal', evidence: 'required', route: '/kriteria-2/asal-mahasiswa' },
  { code: '2.A.3', slug: '2a3', criterion: 2, title: 'Kondisi Jumlah Mahasiswa', inputType: 'Y', entityType: 'mhs_kondisi', evidence: 'optional', route: '/kriteria-2/kondisi-mahasiswa' },
  { code: '2.B.1', slug: '2b1', criterion: 2, title: 'Isi Pembelajaran', inputType: 'M', entityType: 'kurikulum_pemetaan', evidence: 'none', route: '/kriteria-2/isi-pembelajaran' },
  { code: '2.B.2', slug: '2b2', criterion: 2, title: 'Pemetaan CPL dan PL', inputType: 'M', entityType: 'kurikulum_pemetaan', evidence: 'none', route: '/kriteria-2/pemetaan-cpl-pl' },
  { code: '2.B.3', slug: '2b3', criterion: 2, title: 'Peta Pemenuhan CPL', inputType: 'M', entityType: 'kurikulum_pemetaan', evidence: 'none', route: '/kriteria-2/peta-pemenuhan-cpl' },
  { code: '2.B.4', slug: '2b4', criterion: 2, title: 'Rata-rata Masa Tunggu Lulusan', inputType: 'Y', entityType: 'lulusan', evidence: 'optional', route: '/kriteria-2/data-lulusan' },
  { code: '2.B.5', slug: '2b5', criterion: 2, title: 'Kesesuaian Bidang Kerja Lulusan', inputType: 'Y', entityType: 'lulusan', evidence: 'optional', route: '/kriteria-2/data-lulusan' },
  { code: '2.B.6', slug: '2b6', criterion: 2, title: 'Kepuasan Pengguna Lulusan', inputType: 'S', entityType: 'kepuasan_survey', evidence: 'optional', route: '/kriteria-2/kepuasan-pengguna' },
  { code: '2.C', slug: '2c', criterion: 2, title: 'Fleksibilitas Dalam Proses Pembelajaran', inputType: 'E', entityType: 'fleksibilitas', evidence: 'required', route: '/kriteria-2/fleksibilitas-pembelajaran' },
  { code: '2.D', slug: '2d', criterion: 2, title: 'Rekognisi dan Apresiasi Kompetensi Lulusan', inputType: 'E', entityType: 'rekognisi', evidence: 'required', route: '/kriteria-2/rekognisi-lulusan' },

  // Criterion 3 — Relevansi Penelitian
  { code: '3.A.1', slug: '3a1', criterion: 3, title: 'Sarana dan Prasarana Penelitian', inputType: 'D', entityType: 'prasarana', rowFilter: eq(prasaranaTable.usePenelitian, true), evidence: 'required', route: '/kriteria-3/sarana-penelitian' },
  { code: '3.A.2', slug: '3a2', criterion: 3, title: 'Penelitian DTPR, Hibah dan Pembiayaan Penelitian', inputType: 'E', entityType: 'tridharma', rowFilter: eq(tridharmaTable.kind, 'penelitian'), evidence: 'required', route: '/kriteria-3/penelitian' },
  { code: '3.A.3', slug: '3a3', criterion: 3, title: 'Pengembangan DTPR di Bidang Penelitian', inputType: 'E', entityType: 'pengembangan_dtpr', evidence: 'required', route: '/kriteria-3/pengembangan-dtpr' },
  { code: '3.C.1', slug: '3c1', criterion: 3, title: 'Kerjasama Penelitian', inputType: 'E', entityType: 'kerjasama', rowFilter: eq(kerjasamaTable.kind, 'penelitian'), evidence: 'required', route: '/kriteria-3/kerjasama-penelitian' },
  { code: '3.C.2', slug: '3c2', criterion: 3, title: 'Publikasi Penelitian', inputType: 'E', entityType: 'publikasi', evidence: 'required', route: '/kriteria-3/publikasi' },
  { code: '3.C.3', slug: '3c3', criterion: 3, title: 'Perolehan HKI (Granted)', inputType: 'E', entityType: 'hki', rowFilter: eq(hkiTable.kind, 'penelitian'), evidence: 'required', route: '/kriteria-3/hki-penelitian' },

  // Criterion 4 — Relevansi PkM
  { code: '4.A.1', slug: '4a1', criterion: 4, title: 'Sarana dan Prasarana PkM', inputType: 'D', entityType: 'prasarana', rowFilter: eq(prasaranaTable.usePkm, true), evidence: 'required', route: '/kriteria-4/sarana-pkm' },
  { code: '4.A.2', slug: '4a2', criterion: 4, title: 'PkM DTPR, Hibah dan Pembiayaan PkM', inputType: 'E', entityType: 'tridharma', rowFilter: eq(tridharmaTable.kind, 'pkm'), evidence: 'required', route: '/kriteria-4/pkm' },
  { code: '4.C.1', slug: '4c1', criterion: 4, title: 'Kerjasama PkM', inputType: 'E', entityType: 'kerjasama', rowFilter: eq(kerjasamaTable.kind, 'pkm'), evidence: 'required', route: '/kriteria-4/kerjasama-pkm' },
  { code: '4.C.2', slug: '4c2', criterion: 4, title: 'Diseminasi Hasil PkM', inputType: 'E', entityType: 'diseminasi', evidence: 'required', route: '/kriteria-4/diseminasi-pkm' },
  { code: '4.C.3', slug: '4c3', criterion: 4, title: 'Perolehan HKI PkM', inputType: 'E', entityType: 'hki', rowFilter: eq(hkiTable.kind, 'pkm'), evidence: 'required', route: '/kriteria-4/hki-pkm' },

  // Criterion 5 — Akuntabilitas
  { code: '5.1', slug: '51', criterion: 5, title: 'Sistem Tata Kelola', inputType: 'E', entityType: 'tata_kelola', evidence: 'required', route: '/kriteria-5/tata-kelola' },
  { code: '5.2', slug: '52', criterion: 5, title: 'Sarana dan Prasarana Pendidikan', inputType: 'D', entityType: 'prasarana', rowFilter: eq(prasaranaTable.usePendidikan, true), evidence: 'required', route: '/kriteria-5/sarana-pendidikan' },

  // Criterion 6 — Diferensiasi Misi
  { code: '6', slug: '6', criterion: 6, title: 'Kesesuaian Visi, Misi', inputType: 'S', entityType: 'visi_misi', evidence: 'optional', route: '/kriteria-6/visi-misi' },
];
