import type { EntityType } from './entity-type.type';
import type { CompiledTableCore, TableModel } from './table-model.type';
import type { TableStatus } from './table-status.type';

export type SnapshotIdentitasPart = {
  key: 'pengusul' | 'daftar_ps' | 'tim_penyusun';
  label: string;
  entityType: EntityType;
  status: TableStatus;
  entryCount: number;
};

export type SnapshotIdentitasStatus = {
  overall: TableStatus;
  parts: SnapshotIdentitasPart[];
};

export type SnapshotIdentitasModels = {
  pengusul: CompiledTableCore;
  daftarPs: CompiledTableCore;
  timPenyusun: CompiledTableCore;
};

export type SnapshotCoverInfo = {
  prodi: string;
  fakultas: string;
  perguruanTinggi: string;
  orgChart: { fileId: string; name: string } | null;
};

export type SnapshotSummary = {
  completeTables: number;
  totalTables: number;
  unverifiedEntries: number;
  missingEvidenceEntries: number;
  unresolvedWarnings: number;
};

/**
 * Immutable payload stored in `period_snapshot.compiled` (JSONB) when a period is submitted and
 * locked (PRD FR-15 AC3, TRD §10.3). Locked previews and exports deserialize this contract instead
 * of compiling live data, so post-lock master-data edits never alter locked outputs.
 */
export type PeriodSnapshotPayload = {
  version: 1;
  instrumentVersion: string;
  capturedAt: string;
  identitas: SnapshotIdentitasModels;
  identitasStatus: SnapshotIdentitasStatus;
  tables: TableModel[];
  coverInfo: SnapshotCoverInfo;
  summary: SnapshotSummary;
};
