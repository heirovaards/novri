export type TableImportCategory = 'master' | 'identitas' | 'lkps';

export type TableImportCriterion = 1 | 2 | 3 | 4 | 5 | 6;

export type TableImportCatalogItem = {
  /** Unique URL and registry key (e.g. 'mitra', 'identitas-pengusul', '1a1', '2b4', '3a1', '6'). */
  key: string;
  category: TableImportCategory;
  /** Criterion number for LKPS tables, null for Master Data and Identitas. */
  criterion: TableImportCriterion | null;
  /** Official LAM INFOKOM table code (e.g. '1.A.1', '2.B.4', '6'), null for Master Data and Identitas. */
  code: string | null;
  /** Display title in Bahasa Indonesia. */
  title: string;
  /** Application route of the table's management screen. */
  route: string;
  /** Download filename for the per-table Excel template (.xlsx). */
  filename: string;
  /** Folder prefix inside the all-templates ZIP archive. */
  zipFolder: string;
  /** True for Identitas and LKPS tables (blocked when the period is locked or absent). */
  requiresOpenPeriod: boolean;
  /** True when the spec supports updating existing matching rows during commit. */
  supportsUpdateExisting: boolean;
};

export type TableImportCommitResult = {
  inserted: number;
  updated: number;
  skipped: number;
};
