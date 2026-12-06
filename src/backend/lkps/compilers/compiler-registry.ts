import type { CompileCtx, CompiledTableCore } from '@shared/types/table-model.type';
import type { db } from '../../db/client';
import { compileTable1a1PimpinanUnit } from './table-1a1-pimpinan-unit.compiler';
import { compileTable1a2SumberDana } from './table-1a2-sumber-dana.compiler';
import { compileTable1a3PenggunaanDana } from './table-1a3-penggunaan-dana.compiler';
import { compileTable1a4Ewmp } from './table-1a4-ewmp.compiler';
import { compileTable1a5KualifikasiTendik } from './table-1a5-kualifikasi-tendik.compiler';
import { compileTable1bUnitSpmi } from './table-1b-unit-spmi.compiler';
import { compileTable2a1DataMahasiswa } from './table-2a1-data-mahasiswa.compiler';
import { compileTable2a2AsalMahasiswa } from './table-2a2-asal-mahasiswa.compiler';
import { compileTable2a3KondisiMahasiswa } from './table-2a3-kondisi-mahasiswa.compiler';
import { compileTable2b1IsiPembelajaran } from './table-2b1-isi-pembelajaran.compiler';
import { compileTable2b2PemetaanCplPl } from './table-2b2-pemetaan-cpl-pl.compiler';
import { compileTable2b3PetaPemenuhanCpl } from './table-2b3-peta-pemenuhan-cpl.compiler';
import { compileTable2b4MasaTungguLulusan } from './table-2b4-masa-tunggu-lulusan.compiler';
import { compileTable2b5BidangKerjaLulusan } from './table-2b5-bidang-kerja-lulusan.compiler';
import { compileTable2b6KepuasanPengguna } from './table-2b6-kepuasan-pengguna.compiler';
import { compileTable2cFleksibilitasPembelajaran } from './table-2c-fleksibilitas-pembelajaran.compiler';
import { compileTable2dRekognisiLulusan } from './table-2d-rekognisi-lulusan.compiler';
import { compileTable3a1SaranaPenelitian } from './table-3a1-sarana-penelitian.compiler';
import { compileTable3a2Penelitian } from './table-3a2-penelitian.compiler';
import { compileTable3a3PengembanganDtpr } from './table-3a3-pengembangan-dtpr.compiler';
import { compileTable3c1KerjasamaPenelitian } from './table-3c1-kerjasama-penelitian.compiler';
import { compileTable3c2Publikasi } from './table-3c2-publikasi.compiler';
import { compileTable3c3HkiPenelitian } from './table-3c3-hki-penelitian.compiler';
import { compileTable4a1SaranaPkm } from './table-4a1-sarana-pkm.compiler';
import { compileTable4a2Pkm } from './table-4a2-pkm.compiler';
import { compileTable4c1KerjasamaPkm } from './table-4c1-kerjasama-pkm.compiler';
import { compileTable4c2DiseminasiPkm } from './table-4c2-diseminasi-pkm.compiler';
import { compileTable4c3HkiPkm } from './table-4c3-hki-pkm.compiler';
import { compileTable51TataKelola } from './table-51-tata-kelola.compiler';
import { compileTable52SaranaPendidikan } from './table-52-sarana-pendidikan.compiler';
import { compileTable6VisiMisi } from './table-6-visi-misi.compiler';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * One table's own compiler. It returns the table-specific part of the model and never decides
 * Nihil, status, stats or issues — `compileTable` adds those identically for every table — and it
 * checks no permissions, which is the calling query's job (TRD §15.2 rules 1 and 8).
 */
export type TableCompiler = (tx: typeof db | Tx, ctx: CompileCtx) => Promise<CompiledTableCore>;

/**
 * Compilers keyed by `<instrumentVersion>:<code>` (TRD §15.2 rule 7). Keying on the version a
 * period was created under is what lets a future instrument register its own compilers beside
 * these without touching entry code.
 *
 * Written as an explicit map, like `entityRegistry` and `lkpsTableRegistry`: a phase adds its
 * import and its line here, so the registry can be read without knowing which modules happen to
 * have been imported for their side effects.
 *
 * Phases 08–14 add their 31 tables. A code with no compiler yet is skipped by `compileCriterion`,
 * so a criterion previews while its tables are still being built.
 */
export const compilerRegistry: Record<string, TableCompiler> = {
  '2.1:1.A.1': compileTable1a1PimpinanUnit,
  '2.1:1.A.2': compileTable1a2SumberDana,
  '2.1:1.A.3': compileTable1a3PenggunaanDana,
  '2.1:1.A.4': compileTable1a4Ewmp,
  '2.1:1.A.5': compileTable1a5KualifikasiTendik,
  '2.1:1.B': compileTable1bUnitSpmi,
  '2.1:2.A.1': compileTable2a1DataMahasiswa,
  '2.1:2.A.2': compileTable2a2AsalMahasiswa,
  '2.1:2.A.3': compileTable2a3KondisiMahasiswa,
  '2.1:2.B.1': compileTable2b1IsiPembelajaran,
  '2.1:2.B.2': compileTable2b2PemetaanCplPl,
  '2.1:2.B.3': compileTable2b3PetaPemenuhanCpl,
  '2.1:2.B.4': compileTable2b4MasaTungguLulusan,
  '2.1:2.B.5': compileTable2b5BidangKerjaLulusan,
  '2.1:2.B.6': compileTable2b6KepuasanPengguna,
  '2.1:2.C': compileTable2cFleksibilitasPembelajaran,
  '2.1:2.D': compileTable2dRekognisiLulusan,
  '2.1:3.A.1': compileTable3a1SaranaPenelitian,
  '2.1:3.A.2': compileTable3a2Penelitian,
  '2.1:3.A.3': compileTable3a3PengembanganDtpr,
  '2.1:3.C.1': compileTable3c1KerjasamaPenelitian,
  '2.1:3.C.2': compileTable3c2Publikasi,
  '2.1:3.C.3': compileTable3c3HkiPenelitian,
  '2.1:4.A.1': compileTable4a1SaranaPkm,
  '2.1:4.A.2': compileTable4a2Pkm,
  '2.1:4.C.1': compileTable4c1KerjasamaPkm,
  '2.1:4.C.2': compileTable4c2DiseminasiPkm,
  '2.1:4.C.3': compileTable4c3HkiPkm,
  '2.1:5.1': compileTable51TataKelola,
  '2.1:5.2': compileTable52SaranaPendidikan,
  '2.1:6': compileTable6VisiMisi,
};
