import { and, eq, isNull } from 'drizzle-orm';
import type { PeriodAttachmentKind } from '@shared/constants/period-attachment-kinds';
import type { ResolvedPeriod } from '@shared/types/period.type';
import type { TableModel } from '@shared/types/table-model.type';
import type { db } from '../../../db/client';
import { fakultasTable } from '../../../db/tables/fakultas.table';
import { fileTable } from '../../../db/tables/file.table';
import { identitasPengusulTable } from '../../../db/tables/identitas-pengusul.table';
import { periodAttachmentTable } from '../../../db/tables/period-attachment.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { compileAllTables } from '../../../lkps/compilers/compile-all-tables';
import { compileCriterion } from '../../../lkps/compilers/compile-criterion';
import { compileIdentitas, type IdentitasModels } from '../../../lkps/compilers/compile-identitas';
import { compileTable } from '../../../lkps/compilers/compile-table';
import { lkpsTableRegistry } from '../../../lkps/registry/lkps-table-registry';
import { loadLatestSnapshot } from './load-latest-snapshot';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type LoadModelsScope =
  | { kind: 'table'; code: string }
  | { kind: 'criterion'; criterion: 1 | 2 | 3 | 4 | 5 | 6 }
  | { kind: 'full' };

export type ExportCoverInfo = {
  prodi: string;
  fakultas: string;
  perguruanTinggi: string;
  orgChart: { fileId: string; name: string } | null;
};

export type ExportPeriodAttachment = {
  kind: PeriodAttachmentKind;
  fileId: string;
  originalName: string;
  storageKey: string;
};

export type LoadedExportData = {
  models: TableModel[];
  identitas?: IdentitasModels;
  coverInfo: ExportCoverInfo;
  periodAttachments: ExportPeriodAttachment[];
  /** Present when the period is locked and its latest snapshot stored a full `.xlsx` file. */
  snapshotExportFileId: string | null;
};

const DEFAULT_PERGURUAN_TINGGI = 'Universitas Katolik Indonesia Atma Jaya';

/**
 * Loads the compiled `TableModel`s (and, for full exports, Identitas sheets, cover metadata and
 * period attachments) needed by the export handlers.
 *
 * When `period.status === 'locked'`, reads the latest immutable `period_snapshot` so post-lock
 * master-data edits never alter locked exports (FR-15 AC4, FR-12 AC6). Period attachments are
 * still resolved against live `file` rows so evidence links and ZIP bundles stream current blobs.
 * Falls back to live compilation if a locked period has no snapshot row.
 */
export async function loadModelsForExport(
  tx: typeof db | Tx,
  input: { prodiId: string; period: ResolvedPeriod; scope: LoadModelsScope },
): Promise<LoadedExportData> {
  const ctx = { prodiId: input.prodiId, period: input.period, mode: 'export' as const };

  const attachmentRows = await tx
    .select({
      kind: periodAttachmentTable.kind,
      fileId: fileTable.id,
      originalName: fileTable.originalName,
      storageKey: fileTable.storageKey,
    })
    .from(periodAttachmentTable)
    .innerJoin(fileTable, eq(fileTable.id, periodAttachmentTable.fileId))
    .where(eq(periodAttachmentTable.periodId, input.period.id));

  const periodAttachments: ExportPeriodAttachment[] = attachmentRows.map((row) => ({
    kind: row.kind as PeriodAttachmentKind,
    fileId: row.fileId,
    originalName: row.originalName,
    storageKey: row.storageKey,
  }));

  if (input.period.status === 'locked') {
    const snapshot = await loadLatestSnapshot(tx, input.period.id);
    if (snapshot) {
      const byCode = new Map(snapshot.compiled.tables.map((table) => [table.code, table]));
      let models: TableModel[];
      let identitas: IdentitasModels | undefined;

      if (input.scope.kind === 'table') {
        const match = byCode.get(input.scope.code);
        models = match ? [match] : [await compileTable(tx, input.scope.code, ctx)];
      } else if (input.scope.kind === 'criterion') {
        const targetCriterion = input.scope.criterion;
        models = lkpsTableRegistry
          .filter((def) => def.criterion === targetCriterion)
          .map((def) => byCode.get(def.code))
          .filter((table): table is TableModel => table !== undefined);
      } else {
        identitas = snapshot.compiled.identitas;
        models = lkpsTableRegistry
          .map((def) => byCode.get(def.code))
          .filter((table): table is TableModel => table !== undefined);
      }

      return {
        models,
        identitas,
        coverInfo: snapshot.compiled.coverInfo,
        periodAttachments,
        snapshotExportFileId: snapshot.exportFileId,
      };
    }
  }

  let models: TableModel[];
  let identitas: IdentitasModels | undefined;

  if (input.scope.kind === 'table') {
    models = [await compileTable(tx, input.scope.code, ctx)];
  } else if (input.scope.kind === 'criterion') {
    models = await compileCriterion(tx, input.scope.criterion, ctx);
  } else {
    identitas = await compileIdentitas(tx, ctx);
    models = await compileAllTables(tx, ctx);
  }

  const [org] = await tx
    .select({ prodiNama: prodiTable.nama, fakultasNama: fakultasTable.nama })
    .from(prodiTable)
    .innerJoin(fakultasTable, eq(fakultasTable.id, prodiTable.fakultasId))
    .where(eq(prodiTable.id, input.prodiId))
    .limit(1);

  const [verifiedIdentitas] = await tx
    .select({
      namaPs: identitasPengusulTable.namaPs,
      upps: identitasPengusulTable.upps,
      perguruanTinggi: identitasPengusulTable.perguruanTinggi,
    })
    .from(identitasPengusulTable)
    .where(
      and(
        eq(identitasPengusulTable.prodiId, input.prodiId),
        eq(identitasPengusulTable.periodId, input.period.id),
        eq(identitasPengusulTable.status, 'verified'),
        isNull(identitasPengusulTable.deletedAt),
      ),
    )
    .limit(1);

  const orgChartAttachment = periodAttachments.find((row) => row.kind === 'org_chart');

  return {
    models,
    identitas,
    coverInfo: {
      prodi: verifiedIdentitas?.namaPs || org?.prodiNama || 'Sistem Informasi',
      fakultas: verifiedIdentitas?.upps || org?.fakultasNama || 'Fakultas Biosains, Teknologi, dan Inovasi',
      perguruanTinggi: verifiedIdentitas?.perguruanTinggi || DEFAULT_PERGURUAN_TINGGI,
      orgChart: orgChartAttachment ? { fileId: orgChartAttachment.fileId, name: orgChartAttachment.originalName } : null,
    },
    periodAttachments,
    snapshotExportFileId: null,
  };
}
