import type { RefOptionType } from '@shared/constants/ref-option-type-labels';
import type { ImportRowResult } from '@shared/types/import-preview.type';
import type { ResolvedPeriod } from '@shared/types/period.type';
import type { SessionUser } from '@shared/types/session-user.type';
import type { TableImportCommitResult } from '@shared/types/table-import.type';
import type { db } from '../../../db/client';
import type { ImportJobRow } from './save-import-job';

export type TableImportTx = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type TableImportDb = typeof db | TableImportTx;
export type TableImportYearRange = 'ts' | 'ts2_ts' | 'ts3_ts';
export type TableImportCommitOutcome = 'inserted' | 'updated' | 'skipped';

export type TableImportRefOption = { id: string; label: string };
export type TableImportAcademicYearEntry = { id: string; startYear: number; label: string };
export type TableImportDosenEntry = { id: string; nidn: string; nama: string; isDtprTs: boolean };
export type TableImportMahasiswaEntry = { id: string; nim: string; nama: string };
export type TableImportMitraEntry = { id: string; nama: string };
export type TableImportMataKuliahEntry = { id: string; kode: string; nama: string; sks: number; semester: number };
export type TableImportProfilLulusanEntry = { id: string; kode: string; deskripsi: string };
export type TableImportCplEntry = { id: string; kode: string; deskripsi: string };
export type TableImportCpmkEntry = { id: string; cplId: string; cplKode: string; kode: string; deskripsi: string };
export type TableImportTridharmaEntry = { id: string; kind: 'penelitian' | 'pkm'; judul: string; ketuaDosenId: string | null };

export type TableImportContext = {
  prodiId: string;
  /** Guaranteed non-null for specs with `requiresOpenPeriod: true` during preview and commit; may be null on template download. */
  period: ResolvedPeriod | null;
  academicYears: {
    all: TableImportAcademicYearEntry[];
    /** Lowercased academic year label (e.g. '2025/2026') -> academic year entry. */
    byLabel: Map<string, TableImportAcademicYearEntry>;
    byStartYear: Map<number, TableImportAcademicYearEntry>;
  };
  refOptions: {
    byType: Record<RefOptionType, TableImportRefOption[]>;
    /** Per-type lowercased trimmed label -> ref option entry. */
    labelMapByType: Record<RefOptionType, Map<string, TableImportRefOption>>;
  };
  dosen: {
    all: TableImportDosenEntry[];
    /** Trimmed NIDN -> dosen entry. */
    byNidn: Map<string, TableImportDosenEntry>;
    /** Lowercased trimmed nama -> dosen entry. */
    byNama: Map<string, TableImportDosenEntry>;
  };
  mahasiswa: {
    all: TableImportMahasiswaEntry[];
    /** Trimmed NIM -> mahasiswa entry. */
    byNim: Map<string, TableImportMahasiswaEntry>;
  };
  mitra: {
    all: TableImportMitraEntry[];
    /** Lowercased trimmed nama -> mitra entry. */
    byNama: Map<string, TableImportMitraEntry>;
  };
  mataKuliah: {
    all: TableImportMataKuliahEntry[];
    /** Lowercased trimmed kode -> mata kuliah entry. */
    byKode: Map<string, TableImportMataKuliahEntry>;
  };
  profilLulusan: {
    all: TableImportProfilLulusanEntry[];
    /** Lowercased trimmed kode -> profil lulusan entry. */
    byKode: Map<string, TableImportProfilLulusanEntry>;
  };
  cpl: {
    all: TableImportCplEntry[];
    /** Lowercased trimmed kode -> CPL entry. */
    byKode: Map<string, TableImportCplEntry>;
  };
  cpmk: {
    all: TableImportCpmkEntry[];
    /** Lowercased trimmed CPMK kode -> matching CPMK entries (may exist under multiple CPLs). */
    byKode: Map<string, TableImportCpmkEntry[]>;
    /** `${cplKode.toLowerCase()}::${cpmkKode.toLowerCase()}` -> CPMK entry. */
    byCplAndKode: Map<string, TableImportCpmkEntry>;
  };
  tridharma: {
    all: TableImportTridharmaEntry[];
    /** `${kind}::${judul.toLowerCase()}` -> tridharma entry (with its ketuaDosenId). */
    byKindAndJudul: Map<string, TableImportTridharmaEntry>;
  };
};

export type TableImportColumn = {
  /** Exact Excel column header text in row 1. */
  header: string;
  required?: boolean;
  /** Indonesian guidance shown on the Petunjuk sheet. */
  description: string;
  /** Allowed dropdown values for Excel Data Validation. */
  dropdown?: string[] | ((ctx: TableImportContext) => string[]);
  /** Whether blank cells are permitted in Excel Data Validation (defaults to !required). */
  allowBlank?: boolean;
  width?: number;
};

export type TableImportSpec = {
  /** Must match a `key` in `tableImportCatalog`. Stored in `import_job.entity`. */
  key: string;
  /** Domain entity name written to audit logs (e.g. 'mitra', 'dana', 'prasarana', 'lulusan'). */
  entityType: string;
  /** True for Identitas and LKPS tables; false for Master Data. */
  requiresOpenPeriod: boolean;
  /** Official LKPS table codes affected by commits (used to clear Nihil flags & revalidate paths). */
  tableCodes?: string[];
  /** Excel data worksheet name (<= 31 chars, no invalid Excel sheet chars). */
  sheetName: string;
  /** Download filename (.xlsx), matching `tableImportCatalog`. */
  filename: string;
  columns: TableImportColumn[];
  /** Returns 2 realistic placeholder sample rows matching `columns` order. */
  sampleRows: (ctx: TableImportContext) => (string | number)[][];
  /** Table-specific Indonesian instructions listed on the `Petunjuk` sheet. */
  instructions: string[];
  /** Optional override for custom legacy template builders (e.g. dosen, mahasiswa). */
  buildTemplate?: (ctx: TableImportContext) => Promise<Buffer>;
  /** Optional pre-validation snapshot loaded once per preview call (e.g. existing keys for duplicate detection). */
  prepareValidation?: (dbClient: TableImportDb, ctx: TableImportContext) => Promise<Record<string, unknown>>;
  /** Pure per-row validator; may mutate `state` (e.g. `seenKeys` set) to detect intra-file duplicates. */
  validateRow: (raw: Record<string, string>, rowNumber: number, ctx: TableImportContext, state: Record<string, unknown>) => ImportRowResult;
  /** Commits one valid or duplicate row inside the atomic `withActor` transaction. */
  commitRow: (tx: TableImportTx, actor: SessionUser, row: ImportJobRow, ctx: TableImportContext, updateExisting: boolean) => Promise<TableImportCommitOutcome>;
  /** Optional hook executed inside the same `withActor` transaction after all rows are processed. */
  afterCommit?: (tx: TableImportTx, actor: SessionUser, ctx: TableImportContext, counts: TableImportCommitResult) => Promise<void>;
};
