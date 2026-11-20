import type { EntityType } from './entity-type.type';
import type { EntryStatus } from './entry-status.type';
import type { ResolvedPeriod } from './period.type';
import type { TableStatus } from './table-status.type';

/**
 * One cell of an official table. `v: null` renders "—", never an empty cell, so a reader can tell
 * "no value" from a layout gap.
 *
 * `money_juta` carries **rupiah**: the renderer divides by a million and formats to two decimals
 * (TRD §15.2 rule 5). A compiler never pre-divides, so the model stays the single source both the
 * preview and the Excel export read.
 */
export type Cell = {
  v: string | number | null;
  kind?: 'text' | 'int' | 'dec' | 'money_juta' | 'percent' | 'check' | 'evidence';
  align?: 'left' | 'right' | 'center';
  colSpan?: number;
  rowSpan?: number;
  indent?: boolean;
  bold?: boolean;
  evidence?: { fileId: string; name: string }[];
};

export type HeaderCell = { label: string; colSpan?: number; rowSpan?: number };

/**
 * `entry` is absent on a computed row — a group header, a derived line, a subheader — which is
 * also what tells the renderer there is no status to mark and nothing to link to.
 */
export type BodyRow = {
  cells: Cell[];
  variant?: 'data' | 'group' | 'derived' | 'subheader';
  entry?: { entityType: EntityType; id: string; status: EntryStatus };
};

/**
 * The compiled form of one official table: everything the preview renders and everything the
 * Excel export writes, so the two cannot disagree (FR-12.7).
 *
 * `stats` counts **entries**, not violations: `errors` is how many entries carry at least one
 * error, and `missingEvidence` how many fail V-02. One entry breaking three rules counts once.
 */
export type TableModel = {
  code: string;
  title: string;
  preamble?: { label: string; cell: Cell }[];
  header: HeaderCell[][];
  columnCount: number;
  rows: BodyRow[];
  footer: { label: string; labelColSpan: number; cells: Cell[] }[];
  notes: string[];
  isNihil: boolean;
  nihilNote?: string;
  status: TableStatus;
  stats: { verified: number; submitted: number; draftOrReturned: number; missingEvidence: number; errors: number; warnings: number };
  issues: { entityType: EntityType; id: string; label: string; problem: string }[];
};

/**
 * `preview` shows `verified` and `submitted` rows; `export` shows `verified` only. Footers and
 * derived rows are computed from `verified` rows in both modes (TRD §15.2 rules 1 and 2).
 */
export type CompileCtx = { prodiId: string; period: ResolvedPeriod; mode: 'preview' | 'export' };

/**
 * What a table's own compiler produces. `compileTable` adds the four fields a compiler must not
 * decide for itself — Nihil, status, stats and issues — so every table gets them identically.
 */
export type CompiledTableCore = Omit<TableModel, 'isNihil' | 'nihilNote' | 'status' | 'stats' | 'issues'>;
