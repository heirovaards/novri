import { eq } from 'drizzle-orm';
import type { PgTable } from 'drizzle-orm/pg-core';
import type { EntityType } from '@shared/types/entity-type.type';
import type { RuleViolation } from '@shared/types/action-result.type';
import { periodAttachmentKindLabels } from '@shared/constants/period-attachment-kind-labels';
import type { db } from '../../db/client';
import { getTableDefinition } from '../registry/get-table-definition';
import { computeKurikulumCoverage } from '../../features/kriteria-2/lib/compute-kurikulum-coverage';
import { assertNoLinkedOutputs } from '../../features/tridharma/lib/assert-no-linked-outputs';
import { danaTable } from '../../db/tables/dana.table';
import { danaTahunTable } from '../../db/tables/dana-tahun.table';
import { diseminasiTable } from '../../db/tables/diseminasi.table';
import { ewmpTable } from '../../db/tables/ewmp.table';
import { fleksibilitasTable } from '../../db/tables/fleksibilitas.table';
import { fleksibilitasTahunTable } from '../../db/tables/fleksibilitas-tahun.table';
import { hkiTable } from '../../db/tables/hki.table';
import { identitasPengusulTable } from '../../db/tables/identitas-pengusul.table';
import { kepuasanItemTable } from '../../db/tables/kepuasan-item.table';
import { kepuasanSurveyTable } from '../../db/tables/kepuasan-survey.table';
import { kerjasamaTable } from '../../db/tables/kerjasama.table';
import { kerjasamaDanaTable } from '../../db/tables/kerjasama-dana.table';
import { kurikulumPemetaanTable } from '../../db/tables/kurikulum-pemetaan.table';
import { lulusanTable } from '../../db/tables/lulusan.table';
import { mhsAsalTable } from '../../db/tables/mhs-asal.table';
import { mhsAsalTahunTable } from '../../db/tables/mhs-asal-tahun.table';
import { mhsDataTable } from '../../db/tables/mhs-data.table';
import { mhsKondisiTable } from '../../db/tables/mhs-kondisi.table';
import { pengembanganDtprTable } from '../../db/tables/pengembangan-dtpr.table';
import { periodAttachmentTable } from '../../db/tables/period-attachment.table';
import { pimpinanUnitTable } from '../../db/tables/pimpinan-unit.table';
import { prasaranaTable } from '../../db/tables/prasarana.table';
import { publikasiTable } from '../../db/tables/publikasi.table';
import { rekognisiTable } from '../../db/tables/rekognisi.table';
import { rekognisiTahunTable } from '../../db/tables/rekognisi-tahun.table';
import { spmiUnitTable } from '../../db/tables/spmi-unit.table';
import { tataKelolaTable } from '../../db/tables/tata-kelola.table';
import { tendikKualifikasiTable } from '../../db/tables/tendik-kualifikasi.table';
import { timPenyusunTable } from '../../db/tables/tim-penyusun.table';
import { tridharmaTable } from '../../db/tables/tridharma.table';
import { tridharmaDanaTable } from '../../db/tables/tridharma-dana.table';
import { tridharmaDosenTable } from '../../db/tables/tridharma-dosen.table';
import { tridharmaMahasiswaTable } from '../../db/tables/tridharma-mahasiswa.table';
import { uppsProgramTable } from '../../db/tables/upps-program.table';
import { visiMisiTable } from '../../db/tables/visi-misi.table';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** What a queue or history line may put in an entry's one-line summary, already resolved. */
export type SummaryCtx = {
  dosenNama: string | null;
  yearLabel: string | null;
  refLabel: string | null;
  /** Set only when `summarySources.coverage` is true (today only `kurikulum_pemetaan`). */
  coverageLabel?: string | null;
};

/**
 * The single description of one workflow entity (TRD §11). Every generic path — save, submit,
 * verify, return, delete, queue, table status, evidence, history — reads this instead of
 * branching on the entity type.
 *
 * `fields` is the one label source for the entity: V-01 looks a required field's Indonesian label
 * up here, and the verification detail panel renders these in order. `requiredOnSubmit` holds
 * keys into it, so a label never exists twice. Where one entity feeds two official tables whose
 * instrument columns are named differently (`dana`, `tridharma`, `kerjasama`, `hki`), the label
 * combines both readings: these labels are internal, and the official column headings come from
 * the compilers.
 */
export type EntityConfig = {
  entityType: EntityType;
  table: PgTable;
  ownerMode: 'prodi' | 'dosen' | 'dosen_or_prodi';
  anchor: 'period' | 'year' | 'year_values' | 'none';
  yearRange?: 'ts' | 'ts2_ts' | 'ts3_ts';
  evidenceSlots: { slot: string; label: string; required: boolean | ((row: unknown) => boolean) }[];
  fields: { key: string; label: string }[];
  requiredOnSubmit: string[];
  extraEvidenceCheck?: (tx: Tx, row: unknown) => Promise<RuleViolation[]>;
  /**
   * PRD §7.2 rule 4: how many live entries link to this row, blocking its deletion. Undefined on
   * every entity today — nothing can create a linking row before phases 09–11 — and filled in by
   * the phase that introduces the link, so `deleteEntryAction` never grows an entity-specific
   * branch.
   */
  blocksDeleteWhenLinked?: (tx: Tx, row: unknown) => Promise<number>;
  /**
   * For an entity whose `fields` is empty because its real data lives entirely in child rows
   * (today only `kurikulum_pemetaan`): fills the verification detail panel's generic field-list
   * UI (DESIGN §7.8) with values computed from those children instead of columns on the row
   * itself. Undefined on every other entity, the same "undefined until the one phase that needs
   * it" shape as `blocksDeleteWhenLinked`.
   */
  computedFields?: (tx: typeof db | Tx, row: unknown) => Promise<{ key: string; label: string; value: string | null }[]>;
  tableCodes: (row: unknown) => string[];
  childTables?: { table: PgTable; fk: string }[];
  /**
   * Where `buildSummaryCtx` reads the three values `summary` may use. Column names differ per
   * entity, so they are named here rather than guessed — a guess would fail silently as a dash
   * in a queue row instead of as a test failure. `dosen` defaults to `ownerDosenId` and `year`
   * to `academicYearId`; only an entity that departs from those declares one.
   */
  summarySources?: {
    dosen?: string;
    year?: string;
    ref?: { column: string; source: 'ref_option' | 'mitra' };
    /** `buildSummaryCtx` fills `SummaryCtx.coverageLabel` from `computeKurikulumCoverage` instead of a column. */
    coverage?: boolean;
  };
  summary: (row: unknown, ctx: SummaryCtx) => string;
  routeFor: (row: unknown) => string;
};

type AnyRow = Record<string, unknown>;

const asRow = (row: unknown): AnyRow => row as AnyRow;
const text = (value: unknown): string => (value === null || value === undefined || value === '' ? '—' : String(value));

/** Most entities live on the work screen of the first official table they feed. */
function routeOfFirstTable(codes: string[]): string {
  const [first] = codes;
  return first ? getTableDefinition(first).route : '/dashboard';
}

export const entityRegistry: EntityConfig[] = [
  {
    entityType: 'identitas_pengusul',
    table: identitasPengusulTable,
    ownerMode: 'prodi',
    anchor: 'period',
    evidenceSlots: [],
    fields: [
      { key: 'perguruanTinggi', label: 'Perguruan Tinggi' },
      { key: 'upps', label: 'Unit Pengelola Program Studi' },
      { key: 'jenisProgram', label: 'Jenis Program' },
      { key: 'namaPs', label: 'Nama Program Studi' },
      { key: 'alamat', label: 'Alamat' },
      { key: 'telepon', label: 'Nomor Telepon' },
      { key: 'email', label: 'E-Mail' },
      { key: 'website', label: 'Website' },
      { key: 'skPtNomor', label: 'Nomor SK Pendirian PT' },
      { key: 'skPtTanggal', label: 'Tanggal SK Pendirian PT' },
      { key: 'skPtPejabat', label: 'Pejabat Penandatangan SK Pendirian PT' },
      { key: 'skPsNomor', label: 'Nomor SK Pembukaan PS' },
      { key: 'skPsTanggal', label: 'Tanggal SK Pembukaan PS' },
      { key: 'skPsPejabat', label: 'Pejabat Penandatangan SK Pembukaan PS' },
      { key: 'tahunPertama', label: 'Tahun Pertama Kali Menerima Mahasiswa' },
      { key: 'peringkatId', label: 'Peringkat Terbaru Akreditasi PS' },
      { key: 'skAkreditasiNomor', label: 'Nomor SK BAN-PT / LAM' },
    ],
    requiredOnSubmit: [
      'perguruanTinggi',
      'upps',
      'jenisProgram',
      'namaPs',
      'alamat',
      'telepon',
      'email',
      'website',
      'skPtNomor',
      'skPtTanggal',
      'skPtPejabat',
      'skPsNomor',
      'skPsTanggal',
      'skPsPejabat',
      'tahunPertama',
      'peringkatId',
      'skAkreditasiNomor',
    ],
    // The three SK files are period attachments, not entry evidence (PRD §8.1), so V-02 cannot
    // see them: `evidence_link` has no row to find, and `evidenceSlots` is empty. This hook is
    // how they still reach V-02, one violation per missing attachment, labelled from the one
    // place the attachment kinds are named.
    extraEvidenceCheck: async (tx, row) => {
      const periodId = (row as { periodId?: string | null }).periodId;
      if (!periodId) return [];

      const attachments = await tx
        .select({ kind: periodAttachmentTable.kind })
        .from(periodAttachmentTable)
        .where(eq(periodAttachmentTable.periodId, periodId));
      const present = new Set(attachments.map((attachment) => attachment.kind));

      return (['sk_pendirian', 'sk_pembukaan', 'sk_akreditasi'] as const)
        .filter((kind) => !present.has(kind))
        .map((kind) => ({
          ruleId: 'V-02',
          severity: 'error' as const,
          field: kind,
          message: `${periodAttachmentKindLabels[kind]} wajib diunggah sebelum diajukan.`,
        }));
    },
    tableCodes: () => [],
    summary: () => 'Identitas Pengusul',
    routeFor: () => '/identitas/pengusul',
  },
  {
    entityType: 'upps_program',
    table: uppsProgramTable,
    ownerMode: 'prodi',
    anchor: 'period',
    evidenceSlots: [],
    fields: [
      { key: 'jenisProgram', label: 'Jenis Program' },
      { key: 'namaPs', label: 'Nama Program Studi' },
      { key: 'peringkatId', label: 'Status/Peringkat' },
      { key: 'skNomor', label: 'No. SK' },
      { key: 'skTanggal', label: 'Tgl. SK' },
      { key: 'tanggalKadaluarsa', label: 'Tgl. Kadaluarsa' },
      { key: 'isSelf', label: 'Program studi ini' },
      { key: 'jumlahMahasiswaTs', label: 'Jumlah Mahasiswa saat TS' },
    ],
    requiredOnSubmit: ['jenisProgram', 'namaPs', 'peringkatId', 'skNomor', 'skTanggal', 'tanggalKadaluarsa', 'jumlahMahasiswaTs'],
    tableCodes: () => [],
    summary: (row) => text(asRow(row).namaPs),
    routeFor: () => '/identitas/pengusul',
  },
  {
    entityType: 'tim_penyusun',
    table: timPenyusunTable,
    ownerMode: 'prodi',
    anchor: 'period',
    evidenceSlots: [],
    fields: [
      { key: 'dosenId', label: 'Dosen' },
      { key: 'nama', label: 'Nama' },
      { key: 'nidn', label: 'NIDN' },
      { key: 'jabatan', label: 'Jabatan' },
      { key: 'tanggalPengisian', label: 'Tanggal Pengisian' },
      { key: 'sudahTandaTangan', label: 'Sudah menandatangani' },
    ],
    requiredOnSubmit: ['nama', 'nidn', 'jabatan', 'tanggalPengisian'],
    tableCodes: () => [],
    summary: (row) => `${text(asRow(row).nama)} · ${text(asRow(row).jabatan)}`,
    routeFor: () => '/identitas/tim-penyusun',
  },
  {
    entityType: 'pimpinan_unit',
    table: pimpinanUnitTable,
    ownerMode: 'prodi',
    anchor: 'period',
    evidenceSlots: [{ slot: 'bukti', label: 'Lampiran internal', required: false }],
    fields: [
      { key: 'unitKerja', label: 'Unit Kerja' },
      { key: 'dosenId', label: 'Dosen' },
      { key: 'namaKetua', label: 'Nama Ketua' },
      { key: 'periodeJabatan', label: 'Periode Jabatan' },
      { key: 'pendidikanTerakhir', label: 'Pendidikan Terakhir' },
      { key: 'jabatanFungsional', label: 'Jabatan Fungsional' },
      { key: 'tupoksi', label: 'Tugas Pokok dan Fungsi' },
    ],
    requiredOnSubmit: ['unitKerja', 'namaKetua', 'periodeJabatan', 'pendidikanTerakhir', 'jabatanFungsional', 'tupoksi'],
    tableCodes: () => ['1.A.1'],
    summary: (row) => `${text(asRow(row).unitKerja)} · ${text(asRow(row).namaKetua)}`,
    routeFor: () => routeOfFirstTable(['1.A.1']),
  },
  {
    entityType: 'dana',
    table: danaTable,
    ownerMode: 'prodi',
    anchor: 'year_values',
    yearRange: 'ts2_ts',
    evidenceSlots: [{ slot: 'bukti', label: 'Link Bukti', required: true }],
    fields: [
      { key: 'kind', label: 'Jenis Dana' },
      { key: 'kategoriId', label: 'Sumber/Penggunaan Dana' },
      { key: 'labelCustom', label: 'Sumber/Penggunaan Dana (Lainnya)' },
    ],
    requiredOnSubmit: ['kind'],
    tableCodes: (row) => (asRow(row).kind === 'sumber' ? ['1.A.2'] : ['1.A.3']),
    summarySources: { ref: { column: 'kategoriId', source: 'ref_option' } },
    childTables: [{ table: danaTahunTable, fk: 'dana_id' }],
    summary: (row, ctx) => ctx.refLabel ?? text(asRow(row).labelCustom),
    routeFor: (row) => (asRow(row).kind === 'sumber' ? routeOfFirstTable(['1.A.2']) : routeOfFirstTable(['1.A.3'])),
  },
  {
    entityType: 'ewmp',
    table: ewmpTable,
    ownerMode: 'dosen',
    anchor: 'year',
    yearRange: 'ts',
    evidenceSlots: [{ slot: 'bukti', label: 'Lampiran internal', required: false }],
    fields: [
      { key: 'dosenId', label: 'Nama DTPR' },
      { key: 'academicYearId', label: 'Tahun Akademik' },
      { key: 'sksPsSendiri', label: 'SKS Pengajaran pada PS Sendiri' },
      { key: 'sksPsLainPtSendiri', label: 'SKS Pengajaran pada PS Lain, PT Sendiri' },
      { key: 'sksPtLain', label: 'SKS Pengajaran pada PT Lain' },
      { key: 'sksPenelitian', label: 'SKS Penelitian' },
      { key: 'sksPkm', label: 'SKS Pengabdian kepada Masyarakat' },
      { key: 'sksManPtSendiri', label: 'SKS Manajemen PT Sendiri' },
      { key: 'sksManPtLain', label: 'SKS Manajemen PT Lain' },
    ],
    requiredOnSubmit: ['dosenId', 'academicYearId', 'sksPsSendiri', 'sksPsLainPtSendiri', 'sksPtLain', 'sksPenelitian', 'sksPkm', 'sksManPtSendiri', 'sksManPtLain'],
    tableCodes: () => ['1.A.4'],
    summarySources: { dosen: 'dosenId' },
    summary: (_row, ctx) => `EWMP ${ctx.dosenNama ?? '—'} · ${ctx.yearLabel ?? '—'}`,
    routeFor: () => routeOfFirstTable(['1.A.4']),
  },
  {
    entityType: 'tendik_kualifikasi',
    table: tendikKualifikasiTable,
    ownerMode: 'prodi',
    anchor: 'year',
    yearRange: 'ts',
    evidenceSlots: [{ slot: 'bukti', label: 'Lampiran internal', required: false }],
    fields: [
      { key: 'jenisId', label: 'Jenis Tenaga Kependidikan' },
      { key: 'academicYearId', label: 'Tahun Akademik' },
      { key: 'nS3', label: 'S3' },
      { key: 'nS2', label: 'S2' },
      { key: 'nS1', label: 'S1' },
      { key: 'nD4', label: 'D4' },
      { key: 'nD3', label: 'D3' },
      { key: 'nD2', label: 'D2' },
      { key: 'nD1', label: 'D1' },
      { key: 'nSma', label: 'SMA/SMK/MA' },
      { key: 'unitKerja', label: 'Unit Kerja' },
    ],
    requiredOnSubmit: ['jenisId', 'academicYearId', 'nS3', 'nS2', 'nS1', 'nD4', 'nD3', 'nD2', 'nD1', 'nSma', 'unitKerja'],
    tableCodes: () => ['1.A.5'],
    summarySources: { ref: { column: 'jenisId', source: 'ref_option' } },
    summary: (_row, ctx) => `${ctx.refLabel ?? '—'} · ${ctx.yearLabel ?? '—'}`,
    routeFor: () => routeOfFirstTable(['1.A.5']),
  },
  {
    entityType: 'spmi_unit',
    table: spmiUnitTable,
    ownerMode: 'prodi',
    anchor: 'period',
    evidenceSlots: [
      { slot: 'dokumen_spmi', label: 'Dokumen SPMI', required: true },
      { slot: 'bukti_certified', label: 'Bukti Certified Auditor', required: (row) => Number(asRow(row).certified ?? 0) > 0 },
      { slot: 'laporan_audit', label: 'Laporan Audit', required: true },
    ],
    fields: [
      { key: 'level', label: 'Unit SPMI' },
      { key: 'levelCustom', label: 'Unit SPMI (Lainnya)' },
      { key: 'nama', label: 'Nama Unit SPMI' },
      { key: 'jumlahAuditor', label: 'Jumlah Auditor Mutu Internal' },
      { key: 'certified', label: 'Certified' },
      { key: 'nonCertified', label: 'Non Certified' },
      { key: 'frekuensiPerTahun', label: 'Frekuensi audit/monev per tahun' },
    ],
    // `level` dropped (Phase 11): it's the ref-or-custom union field ("Unit SPMI" select or
    // "Lainnya" + text), already guaranteed by the schema's own superRefine, same bug and fix as
    // `fleksibilitas`/`rekognisi` just below — user confirmed fixing this already-shipped
    // Phase 08 entry too, since nothing has exercised the Lainnya path through submit yet.
    requiredOnSubmit: ['nama', 'jumlahAuditor', 'certified', 'nonCertified', 'frekuensiPerTahun'],
    tableCodes: () => ['1.B'],
    summary: (row) => `${text(asRow(row).level)} · ${text(asRow(row).nama)}`,
    routeFor: () => routeOfFirstTable(['1.B']),
  },
  {
    entityType: 'mhs_data',
    table: mhsDataTable,
    ownerMode: 'prodi',
    anchor: 'year',
    yearRange: 'ts3_ts',
    evidenceSlots: [{ slot: 'bukti', label: 'Lampiran internal', required: false }],
    fields: [
      { key: 'academicYearId', label: 'Tahun Akademik' },
      { key: 'dayaTampung', label: 'Daya Tampung' },
      { key: 'pendaftar', label: 'Pendaftar' },
      { key: 'pendaftarAfirmasi', label: 'Pendaftar Afirmasi' },
      { key: 'pendaftarKk', label: 'Pendaftar Kebutuhan Khusus' },
      { key: 'baruRegDiterima', label: 'Mahasiswa Baru Reguler — Diterima' },
      { key: 'baruRegAfirmasi', label: 'Mahasiswa Baru Reguler — Afirmasi' },
      { key: 'baruRegKk', label: 'Mahasiswa Baru Reguler — Kebutuhan Khusus' },
      { key: 'baruRplDiterima', label: 'Mahasiswa Baru RPL — Diterima' },
      { key: 'baruRplAfirmasi', label: 'Mahasiswa Baru RPL — Afirmasi' },
      { key: 'baruRplKk', label: 'Mahasiswa Baru RPL — Kebutuhan Khusus' },
      { key: 'aktifRegDiterima', label: 'Mahasiswa Aktif Reguler — Diterima' },
      { key: 'aktifRegAfirmasi', label: 'Mahasiswa Aktif Reguler — Afirmasi' },
      { key: 'aktifRegKk', label: 'Mahasiswa Aktif Reguler — Kebutuhan Khusus' },
      { key: 'aktifRplDiterima', label: 'Mahasiswa Aktif RPL — Diterima' },
      { key: 'aktifRplAfirmasi', label: 'Mahasiswa Aktif RPL — Afirmasi' },
      { key: 'aktifRplKk', label: 'Mahasiswa Aktif RPL — Kebutuhan Khusus' },
    ],
    requiredOnSubmit: [
      'academicYearId',
      'dayaTampung',
      'pendaftar',
      'pendaftarAfirmasi',
      'pendaftarKk',
      'baruRegDiterima',
      'baruRegAfirmasi',
      'baruRegKk',
      'baruRplDiterima',
      'baruRplAfirmasi',
      'baruRplKk',
      'aktifRegDiterima',
      'aktifRegAfirmasi',
      'aktifRegKk',
      'aktifRplDiterima',
      'aktifRplAfirmasi',
      'aktifRplKk',
    ],
    tableCodes: () => ['2.A.1'],
    summary: (_row, ctx) => `Data Mahasiswa ${ctx.yearLabel ?? '—'}`,
    routeFor: () => routeOfFirstTable(['2.A.1']),
  },
  {
    entityType: 'mhs_asal',
    table: mhsAsalTable,
    ownerMode: 'prodi',
    anchor: 'year_values',
    yearRange: 'ts2_ts',
    evidenceSlots: [{ slot: 'bukti', label: 'Link Bukti', required: true }],
    fields: [
      { key: 'kategori', label: 'Asal Mahasiswa' },
      { key: 'rincian', label: 'Rincian' },
    ],
    requiredOnSubmit: ['kategori'],
    tableCodes: () => ['2.A.2'],
    childTables: [{ table: mhsAsalTahunTable, fk: 'mhs_asal_id' }],
    summary: (row) => `${text(asRow(row).kategori)}${asRow(row).rincian ? ` · ${text(asRow(row).rincian)}` : ''}`,
    routeFor: () => routeOfFirstTable(['2.A.2']),
  },
  {
    entityType: 'mhs_kondisi',
    table: mhsKondisiTable,
    ownerMode: 'prodi',
    anchor: 'period',
    yearRange: 'ts2_ts',
    evidenceSlots: [{ slot: 'bukti', label: 'Lampiran internal', required: false }],
    fields: [
      { key: 'cohortYearId', label: 'Angkatan' },
      { key: 'aktifTs', label: 'Mahasiswa Aktif pada saat TS' },
      { key: 'lulusTs', label: 'Lulus pada saat TS' },
      { key: 'doTs', label: 'Mengundurkan Diri/DO pada saat TS' },
    ],
    requiredOnSubmit: ['cohortYearId', 'aktifTs', 'lulusTs', 'doTs'],
    tableCodes: () => ['2.A.3'],
    summarySources: { year: 'cohortYearId' },
    summary: (_row, ctx) => `Kondisi Mahasiswa angkatan ${ctx.yearLabel ?? '—'}`,
    routeFor: () => routeOfFirstTable(['2.A.3']),
  },
  {
    entityType: 'kurikulum_pemetaan',
    table: kurikulumPemetaanTable,
    ownerMode: 'dosen_or_prodi',
    anchor: 'period',
    evidenceSlots: [],
    // The matrices are the child rows; the parent carries no fields of its own.
    fields: [],
    requiredOnSubmit: [],
    tableCodes: () => ['2.B.1', '2.B.2', '2.B.3'],
    // `mk_pl`/`cpl_pl`/`cpmk_mk` are NOT children of this row: they carry no `kurikulum_pemetaan_id`
    // column at all (confirmed against their table files in phase 10) — they are plain,
    // prodi-wide join tables between master rows (Mata Kuliah/PL/CPL/CPMK), outliving any one
    // period's mapping record. `loadEntry` would throw `UNEXPECTED` on the first real use of this
    // entry (submit/verify/delete) if `childTables` claimed a column that does not exist, which is
    // exactly what phase 10 found when it became the first phase to actually exercise this path —
    // `childTables` stays empty, and `computeKurikulumCoverage` reads the three join tables
    // directly by their real keys instead.
    // `fields: []` leaves the verification detail panel's generic field list empty; this is the
    // one place that fills it, from the same coverage computation V-23 runs.
    computedFields: async (tx, row) => {
      const prodiId = (row as { prodiId?: string | null }).prodiId;
      if (!prodiId) return [];

      const coverage = await computeKurikulumCoverage(tx, prodiId);
      const unmappedLabel = (items: { kode: string }[]): string | null => (items.length === 0 ? null : items.map((item) => item.kode).join(', '));

      return [
        { key: 'mkCoverage', label: 'Mata Kuliah dipetakan', value: `${coverage.mk.mapped} / ${coverage.mk.total}` },
        { key: 'cplCoverage', label: 'CPL dipetakan', value: `${coverage.cpl.mapped} / ${coverage.cpl.total}` },
        { key: 'cpmkCoverage', label: 'CPMK dipetakan', value: `${coverage.cpmk.mapped} / ${coverage.cpmk.total}` },
        { key: 'mkUnmapped', label: 'Mata Kuliah belum dipetakan', value: unmappedLabel(coverage.mk.unmapped) },
        { key: 'cplUnmapped', label: 'CPL belum dipetakan', value: unmappedLabel(coverage.cpl.unmapped) },
        { key: 'cpmkUnmapped', label: 'CPMK belum dipetakan', value: unmappedLabel(coverage.cpmk.unmapped) },
      ];
    },
    summarySources: { coverage: true },
    summary: (_row, ctx) => (ctx.coverageLabel ? `Pemetaan Kurikulum · ${ctx.coverageLabel}` : 'Pemetaan Kurikulum'),
    routeFor: () => routeOfFirstTable(['2.B.1']),
  },
  {
    entityType: 'lulusan',
    table: lulusanTable,
    ownerMode: 'prodi',
    anchor: 'year',
    yearRange: 'ts2_ts',
    evidenceSlots: [{ slot: 'bukti', label: 'Lampiran internal', required: false }],
    fields: [
      { key: 'academicYearId', label: 'Tahun Lulus' },
      { key: 'jumlahLulusan', label: 'Jumlah Lulusan' },
      { key: 'jumlahTerlacak', label: 'Jumlah Lulusan yang Terlacak' },
      { key: 'rataTungguBulan', label: 'Rata-rata Waktu Tunggu (Bulan)' },
      { key: 'infokom', label: 'Profesi Kerja Bidang Infokom' },
      { key: 'nonInfokom', label: 'Profesi Kerja Bidang NON Infokom' },
      { key: 'multinasional', label: 'Lingkup: Multinasional/Internasional' },
      { key: 'nasional', label: 'Lingkup: Nasional' },
      { key: 'wirausaha', label: 'Lingkup: Wirausaha' },
    ],
    requiredOnSubmit: ['academicYearId', 'jumlahLulusan', 'jumlahTerlacak', 'rataTungguBulan', 'infokom', 'nonInfokom', 'multinasional', 'nasional', 'wirausaha'],
    tableCodes: () => ['2.B.4', '2.B.5'],
    summary: (_row, ctx) => `Data Lulusan ${ctx.yearLabel ?? '—'}`,
    routeFor: () => routeOfFirstTable(['2.B.4']),
  },
  {
    entityType: 'kepuasan_survey',
    table: kepuasanSurveyTable,
    ownerMode: 'prodi',
    anchor: 'year',
    yearRange: 'ts',
    evidenceSlots: [{ slot: 'bukti', label: 'Lampiran internal', required: false }],
    fields: [
      { key: 'academicYearId', label: 'Tahun Akademik' },
      { key: 'jumlahResponden', label: 'Jumlah pengguna lulusan sebagai responden' },
    ],
    requiredOnSubmit: ['academicYearId', 'jumlahResponden'],
    tableCodes: () => ['2.B.6'],
    childTables: [{ table: kepuasanItemTable, fk: 'survey_id' }],
    summary: (_row, ctx) => `Kepuasan Pengguna Lulusan ${ctx.yearLabel ?? '—'}`,
    routeFor: () => routeOfFirstTable(['2.B.6']),
  },
  {
    entityType: 'fleksibilitas',
    table: fleksibilitasTable,
    ownerMode: 'prodi',
    anchor: 'year_values',
    yearRange: 'ts2_ts',
    evidenceSlots: [{ slot: 'bukti', label: 'Link Bukti', required: true }],
    fields: [
      { key: 'bentukId', label: 'Bentuk Pembelajaran' },
      { key: 'labelCustom', label: 'Bentuk Pembelajaran (Lainnya)' },
    ],
    // Empty, like `dana`'s `requiredOnSubmit: ['kind']` leaving `kategoriId`/`labelCustom` out:
    // the schema's own superRefine already requires exactly one of `bentukId`/`labelCustom`
    // before `saveEntry` is ever called, so a bare `['bentukId']` here (Phase 06's original
    // value) blocked every "Lainnya" row from ever reaching "Ajukan" — found by Phase 11's
    // fleksibilitas thinker (V-01 would fire "Bentuk Pembelajaran wajib diisi." even though the
    // row legitimately has `labelCustom` set instead).
    requiredOnSubmit: [],
    tableCodes: () => ['2.C'],
    summarySources: { ref: { column: 'bentukId', source: 'ref_option' } },
    childTables: [{ table: fleksibilitasTahunTable, fk: 'fleksibilitas_id' }],
    summary: (row, ctx) => ctx.refLabel ?? text(asRow(row).labelCustom),
    routeFor: () => routeOfFirstTable(['2.C']),
  },
  {
    entityType: 'rekognisi',
    table: rekognisiTable,
    ownerMode: 'prodi',
    anchor: 'year_values',
    yearRange: 'ts2_ts',
    evidenceSlots: [{ slot: 'bukti', label: 'Link Bukti', required: true }],
    fields: [
      { key: 'sumberId', label: 'Sumber Rekognisi' },
      { key: 'sumberCustom', label: 'Sumber Rekognisi (Lainnya)' },
      { key: 'jenisPengakuan', label: 'Jenis Pengakuan Lulusan (Rekognisi)' },
    ],
    // `sumberId` dropped, same fix and reasoning as `fleksibilitas.requiredOnSubmit` just below:
    // it's the ref-or-custom union field, already guaranteed by the schema's own superRefine, so
    // leaving it here would block every "Lainnya"-path row the same way. Found by Phase 11's
    // rekognisi thinker.
    requiredOnSubmit: ['jenisPengakuan'],
    tableCodes: () => ['2.D'],
    summarySources: { ref: { column: 'sumberId', source: 'ref_option' } },
    childTables: [{ table: rekognisiTahunTable, fk: 'rekognisi_id' }],
    summary: (row, ctx) => `${ctx.refLabel ?? text(asRow(row).sumberCustom)} · ${text(asRow(row).jenisPengakuan)}`,
    routeFor: () => routeOfFirstTable(['2.D']),
  },
  {
    entityType: 'prasarana',
    table: prasaranaTable,
    ownerMode: 'prodi',
    anchor: 'none',
    evidenceSlots: [{ slot: 'bukti', label: 'Link Bukti', required: true }],
    fields: [
      { key: 'nama', label: 'Nama Prasarana' },
      { key: 'dayaTampung', label: 'Daya Tampung' },
      { key: 'luasM2', label: 'Luas Ruang (m²)' },
      { key: 'kepemilikan', label: 'Kepemilikan' },
      { key: 'lisensi', label: 'Lisensi' },
      { key: 'perangkat', label: 'Perangkat' },
      { key: 'usePenelitian', label: 'Digunakan untuk Penelitian' },
      { key: 'usePkm', label: 'Digunakan untuk PkM' },
      { key: 'usePendidikan', label: 'Digunakan untuk Pendidikan' },
    ],
    requiredOnSubmit: ['nama', 'dayaTampung', 'luasM2', 'kepemilikan', 'lisensi', 'perangkat'],
    tableCodes: (row) => {
      const entry = asRow(row);
      const codes: string[] = [];
      if (entry.usePenelitian) codes.push('3.A.1');
      if (entry.usePkm) codes.push('4.A.1');
      if (entry.usePendidikan) codes.push('5.2');
      return codes;
    },
    summary: (row) => text(asRow(row).nama),
    routeFor: (row) => {
      const entry = asRow(row);
      if (entry.usePenelitian) return routeOfFirstTable(['3.A.1']);
      if (entry.usePkm) return routeOfFirstTable(['4.A.1']);
      return routeOfFirstTable(['5.2']);
    },
  },
  {
    entityType: 'tridharma',
    table: tridharmaTable,
    ownerMode: 'dosen',
    anchor: 'year_values',
    yearRange: 'ts2_ts',
    evidenceSlots: [{ slot: 'bukti', label: 'Link Bukti', required: true }],
    fields: [
      { key: 'kind', label: 'Jenis' },
      { key: 'judul', label: 'Judul Penelitian/PkM' },
      { key: 'jenisHibahId', label: 'Jenis Hibah' },
      { key: 'sumberLingkup', label: 'Sumber' },
      { key: 'durasiTahun', label: 'Durasi (tahun)' },
    ],
    requiredOnSubmit: ['kind', 'judul', 'jenisHibahId', 'sumberLingkup', 'durasiTahun'],
    tableCodes: (row) => (asRow(row).kind === 'penelitian' ? ['3.A.2'] : ['4.A.2']),
    childTables: [
      { table: tridharmaDanaTable, fk: 'tridharma_id' },
      { table: tridharmaDosenTable, fk: 'tridharma_id' },
      { table: tridharmaMahasiswaTable, fk: 'tridharma_id' },
    ],
    // PRD §7.2 rule 4's first real implementation (Phase 12) — see `assert-no-linked-outputs.ts`'s
    // own doc comment for why `diseminasi` is counted even though it has no screen until Phase 13.
    blocksDeleteWhenLinked: (tx, row) => assertNoLinkedOutputs(tx, (asRow(row).id as string)),
    summary: (row, ctx) => `${text(asRow(row).judul)} · Ketua: ${ctx.dosenNama ?? '—'}`,
    routeFor: (row) => (asRow(row).kind === 'penelitian' ? routeOfFirstTable(['3.A.2']) : routeOfFirstTable(['4.A.2'])),
  },
  {
    entityType: 'pengembangan_dtpr',
    table: pengembanganDtprTable,
    ownerMode: 'dosen',
    anchor: 'year',
    yearRange: 'ts2_ts',
    evidenceSlots: [{ slot: 'bukti', label: 'Link Bukti', required: true }],
    fields: [
      { key: 'dosenId', label: 'Nama DTPR' },
      { key: 'jenisId', label: 'Jenis Pengembangan DTPR' },
      { key: 'academicYearId', label: 'Tahun Akademik' },
      { key: 'keterangan', label: 'Keterangan' },
    ],
    requiredOnSubmit: ['dosenId', 'jenisId', 'academicYearId'],
    tableCodes: () => ['3.A.3'],
    summarySources: { dosen: 'dosenId', ref: { column: 'jenisId', source: 'ref_option' } },
    summary: (_row, ctx) => `${ctx.refLabel ?? '—'} · ${ctx.dosenNama ?? '—'} · ${ctx.yearLabel ?? '—'}`,
    routeFor: () => routeOfFirstTable(['3.A.3']),
  },
  {
    entityType: 'kerjasama',
    table: kerjasamaTable,
    ownerMode: 'dosen_or_prodi',
    anchor: 'year_values',
    yearRange: 'ts2_ts',
    evidenceSlots: [{ slot: 'bukti', label: 'Link Bukti', required: true }],
    fields: [
      { key: 'kind', label: 'Jenis' },
      { key: 'judul', label: 'Judul Kerjasama' },
      { key: 'mitraId', label: 'Mitra Kerja Sama' },
      { key: 'sumberLingkup', label: 'Sumber' },
      { key: 'durasiTahun', label: 'Durasi (Tahun)' },
    ],
    requiredOnSubmit: ['kind', 'judul', 'mitraId', 'sumberLingkup', 'durasiTahun'],
    tableCodes: (row) => (asRow(row).kind === 'penelitian' ? ['3.C.1'] : ['4.C.1']),
    childTables: [{ table: kerjasamaDanaTable, fk: 'kerjasama_id' }],
    summary: (row) => text(asRow(row).judul),
    routeFor: (row) => (asRow(row).kind === 'penelitian' ? routeOfFirstTable(['3.C.1']) : routeOfFirstTable(['4.C.1'])),
  },
  {
    entityType: 'publikasi',
    table: publikasiTable,
    ownerMode: 'dosen',
    anchor: 'year',
    yearRange: 'ts2_ts',
    evidenceSlots: [{ slot: 'bukti', label: 'Link Bukti', required: true }],
    fields: [
      { key: 'dosenId', label: 'Nama DTPR' },
      { key: 'judul', label: 'Judul Publikasi' },
      { key: 'jenis', label: 'Jenis Publikasi' },
      { key: 'academicYearId', label: 'Tahun Terbit' },
      { key: 'tridharmaId', label: 'Penelitian terkait' },
      { key: 'urlDoi', label: 'URL / DOI' },
    ],
    requiredOnSubmit: ['dosenId', 'judul', 'jenis', 'academicYearId'],
    tableCodes: () => ['3.C.2'],
    summarySources: { dosen: 'dosenId' },
    summary: (row, ctx) => `${text(asRow(row).judul)} · ${ctx.dosenNama ?? '—'}`,
    routeFor: () => routeOfFirstTable(['3.C.2']),
  },
  {
    entityType: 'diseminasi',
    table: diseminasiTable,
    ownerMode: 'dosen',
    anchor: 'year',
    yearRange: 'ts2_ts',
    evidenceSlots: [{ slot: 'bukti', label: 'Link Bukti', required: true }],
    fields: [
      { key: 'tridharmaId', label: 'PkM' },
      { key: 'lingkup', label: 'Diseminasi Hasil PkM' },
      { key: 'academicYearId', label: 'Tahun Akademik' },
      { key: 'bentuk', label: 'Bentuk Diseminasi' },
    ],
    requiredOnSubmit: ['tridharmaId', 'lingkup', 'academicYearId'],
    tableCodes: () => ['4.C.2'],
    summary: (row, ctx) => `Diseminasi ${text(asRow(row).lingkup)} · ${ctx.dosenNama ?? '—'}`,
    routeFor: () => routeOfFirstTable(['4.C.2']),
  },
  {
    entityType: 'hki',
    table: hkiTable,
    ownerMode: 'dosen',
    anchor: 'year',
    yearRange: 'ts2_ts',
    evidenceSlots: [{ slot: 'bukti', label: 'Link Bukti', required: true }],
    fields: [
      { key: 'kind', label: 'Jenis' },
      { key: 'judul', label: 'Judul' },
      { key: 'jenisId', label: 'Jenis HKI' },
      { key: 'dosenId', label: 'Nama DTPR' },
      { key: 'academicYearId', label: 'Tahun Perolehan' },
      { key: 'tridharmaId', label: 'Penelitian/PkM terkait' },
    ],
    requiredOnSubmit: ['kind', 'judul', 'jenisId', 'dosenId', 'academicYearId'],
    tableCodes: (row) => (asRow(row).kind === 'penelitian' ? ['3.C.3'] : ['4.C.3']),
    summary: (row, ctx) => `${text(asRow(row).judul)} · ${ctx.dosenNama ?? '—'}`,
    routeFor: (row) => (asRow(row).kind === 'penelitian' ? routeOfFirstTable(['3.C.3']) : routeOfFirstTable(['4.C.3'])),
  },
  {
    entityType: 'tata_kelola',
    table: tataKelolaTable,
    ownerMode: 'prodi',
    anchor: 'period',
    evidenceSlots: [{ slot: 'bukti', label: 'Link Bukti', required: true }],
    fields: [
      { key: 'jenisId', label: 'Jenis Tata Kelola' },
      { key: 'jenisCustom', label: 'Jenis Tata Kelola (Lainnya)' },
      { key: 'namaSistem', label: 'Nama Sistem Informasi' },
      { key: 'akses', label: 'Akses' },
      { key: 'unitPengelola', label: 'Unit Kerja/SDM Pengelola' },
    ],
    // `jenisId` dropped, same fix and reasoning as `fleksibilitas.requiredOnSubmit` above: the
    // schema's own superRefine already requires exactly one of `jenisId`/`jenisCustom`, so
    // listing the reference half here too (Phase 06's original value) would block every
    // "Lainnya" row from ever reaching "Ajukan".
    requiredOnSubmit: ['namaSistem', 'akses', 'unitPengelola'],
    tableCodes: () => ['5.1'],
    summarySources: { ref: { column: 'jenisId', source: 'ref_option' } },
    summary: (row, ctx) => `${ctx.refLabel ?? text(asRow(row).jenisCustom)} · ${text(asRow(row).namaSistem)}`,
    routeFor: () => routeOfFirstTable(['5.1']),
  },
  {
    entityType: 'visi_misi',
    table: visiMisiTable,
    ownerMode: 'prodi',
    anchor: 'period',
    evidenceSlots: [{ slot: 'bukti', label: 'Lampiran internal', required: false }],
    fields: [
      { key: 'visiPt', label: 'Visi PT' },
      { key: 'visiUpps', label: 'Visi UPPS' },
      { key: 'visiKeilmuanPs', label: 'Visi Keilmuan PS' },
      { key: 'misiPt', label: 'Misi PT' },
      { key: 'misiUpps', label: 'Misi UPPS' },
    ],
    requiredOnSubmit: ['visiPt', 'visiUpps', 'visiKeilmuanPs', 'misiPt', 'misiUpps'],
    tableCodes: () => ['6'],
    summary: () => 'Kesesuaian Visi, Misi',
    routeFor: () => routeOfFirstTable(['6']),
  },
];
