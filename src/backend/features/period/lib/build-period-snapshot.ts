import { and, eq, isNull, max } from 'drizzle-orm';
import { formatAcademicYear } from '@shared/format/format-academic-year';
import type { ResolvedPeriod } from '@shared/types/period.type';
import type { PeriodSnapshotPayload, SnapshotCoverInfo } from '@shared/types/period-snapshot.type';
import type { db } from '../../../db/client';
import { fakultasTable } from '../../../db/tables/fakultas.table';
import { fileTable } from '../../../db/tables/file.table';
import { identitasPengusulTable } from '../../../db/tables/identitas-pengusul.table';
import { periodAttachmentTable } from '../../../db/tables/period-attachment.table';
import { periodSnapshotTable } from '../../../db/tables/period-snapshot.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { compileAllTables } from '../../../lkps/compilers/compile-all-tables';
import { compileIdentitas } from '../../../lkps/compilers/compile-identitas';
import { buildExportFilename } from '../../../lkps/render/build-export-filename';
import { buildLkpsWorkbook } from '../../../lkps/render/build-lkps-workbook';
import { DomainError } from '../../../shared/domain-error';
import { getStorage } from '../../../storage/get-storage';
import { hashFileSha256 } from '../../evidence/lib/hash-file-sha256';
import { computePeriodSubmissionCheck, type PeriodSubmissionCheck } from './compute-period-submission-check';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const DEFAULT_PERGURUAN_TINGGI = 'Universitas Katolik Indonesia Atma Jaya';
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export type BuildPeriodSnapshotInput = {
  prodiId: string;
  period: ResolvedPeriod;
  actor: { id: string; name: string };
  /** Optional precomputed submission check from `submitPeriodAction` to avoid running it twice. */
  check?: PeriodSubmissionCheck;
};

export type BuiltPeriodSnapshot = {
  id: string;
  periodId: string;
  seq: number;
  exportFileId: string;
  storageKey: string;
  payload: PeriodSnapshotPayload;
  createdAt: Date;
};

async function loadCoverInfo(tx: typeof db | Tx, prodiId: string, periodId: string): Promise<SnapshotCoverInfo> {
  const [org] = await tx
    .select({ prodiNama: prodiTable.nama, fakultasNama: fakultasTable.nama })
    .from(prodiTable)
    .innerJoin(fakultasTable, eq(fakultasTable.id, prodiTable.fakultasId))
    .where(eq(prodiTable.id, prodiId))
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
        eq(identitasPengusulTable.prodiId, prodiId),
        eq(identitasPengusulTable.periodId, periodId),
        eq(identitasPengusulTable.status, 'verified'),
        isNull(identitasPengusulTable.deletedAt),
      ),
    )
    .limit(1);

  const [orgChart] = await tx
    .select({ fileId: fileTable.id, name: fileTable.originalName })
    .from(periodAttachmentTable)
    .innerJoin(fileTable, eq(fileTable.id, periodAttachmentTable.fileId))
    .where(and(eq(periodAttachmentTable.periodId, periodId), eq(periodAttachmentTable.kind, 'org_chart')))
    .limit(1);

  return {
    prodi: verifiedIdentitas?.namaPs || org?.prodiNama || 'Sistem Informasi',
    fakultas: verifiedIdentitas?.upps || org?.fakultasNama || 'Fakultas Biosains, Teknologi, dan Inovasi',
    perguruanTinggi: verifiedIdentitas?.perguruanTinggi || DEFAULT_PERGURUAN_TINGGI,
    orgChart: orgChart ? { fileId: orgChart.fileId, name: orgChart.name } : null,
  };
}

/**
 * Compiles Identitas and all 31 official tables in `export` mode (verified rows only), generates
 * the immutable full `.xlsx` workbook, writes it to storage under
 * `{prodiId}/snapshots/{periodId}/{seq}.xlsx`, and records an immutable `period_snapshot` row with
 * `seq = prev + 1` (PRD FR-15 AC3/AC6, TRD §7.3/§10.3).
 */
export async function buildPeriodSnapshot(tx: typeof db | Tx, input: BuildPeriodSnapshotInput): Promise<BuiltPeriodSnapshot> {
  const [latest] = await tx
    .select({ maxSeq: max(periodSnapshotTable.seq) })
    .from(periodSnapshotTable)
    .where(eq(periodSnapshotTable.periodId, input.period.id));
  const seq = (latest?.maxSeq ?? 0) + 1;

  const check = input.check ?? (await computePeriodSubmissionCheck(tx, { prodiId: input.prodiId, period: input.period }));
  const ctx = { prodiId: input.prodiId, period: input.period, mode: 'export' as const };
  const identitas = await compileIdentitas(tx, ctx);
  const tables = await compileAllTables(tx, ctx);
  const coverInfo = await loadCoverInfo(tx, input.prodiId, input.period.id);

  const capturedAt = new Date();
  const payload: PeriodSnapshotPayload = {
    version: 1,
    instrumentVersion: input.period.instrumentVersion,
    capturedAt: capturedAt.toISOString(),
    identitas,
    identitasStatus: check.identitas,
    tables,
    coverInfo,
    summary: {
      completeTables: check.completeTables,
      totalTables: check.totalTables,
      unverifiedEntries: check.unverifiedEntries,
      missingEvidenceEntries: check.missingEvidenceCount,
      unresolvedWarnings: check.unresolvedWarningCount,
    },
  };

  const tsAcademicYear = formatAcademicYear(input.period.ts.startYear);
  const buffer = await buildLkpsWorkbook({
    models: tables,
    identitas,
    scope: 'full',
    evidenceMode: 'url',
    meta: {
      prodi: coverInfo.prodi,
      fakultas: coverInfo.fakultas,
      perguruanTinggi: coverInfo.perguruanTinggi,
      tsLabel: `TS ${tsAcademicYear}`,
      exportedAt: capturedAt,
      exportedBy: input.actor.name,
      orgChart: coverInfo.orgChart,
    },
  });

  const sha256 = hashFileSha256(buffer);
  const storageKey = `${input.prodiId}/snapshots/${input.period.id}/${seq}.xlsx`;
  const originalName = buildExportFilename({
    prodi: coverInfo.prodi,
    tsLabel: tsAcademicYear,
    scope: `Snapshot-${seq}`,
    date: capturedAt,
    ext: 'xlsx',
  });

  const storage = getStorage();
  await storage.put(storageKey, buffer, XLSX_MIME);

  let exportFileId: string;
  let storedKey = storageKey;
  let wroteNewBlob = true;

  try {
    const [insertedFile] = await tx
      .insert(fileTable)
      .values({
        prodiId: input.prodiId,
        storageKey,
        originalName,
        mime: XLSX_MIME,
        sizeBytes: buffer.byteLength,
        sha256,
        uploadedBy: input.actor.id,
      })
      .onConflictDoNothing({ target: [fileTable.prodiId, fileTable.sha256] })
      .returning({ id: fileTable.id });

    if (insertedFile) {
      exportFileId = insertedFile.id;
    } else {
      // Identical workbook bytes already exist for this prodi (e.g. rapid resubmit within one
      // second): reuse the winning file row and drop the duplicate blob so storage stays clean.
      const [existingFile] = await tx
        .select({ id: fileTable.id, storageKey: fileTable.storageKey })
        .from(fileTable)
        .where(and(eq(fileTable.prodiId, input.prodiId), eq(fileTable.sha256, sha256)))
        .limit(1);
      if (!existingFile) throw new DomainError('UNEXPECTED', 'Gagal menyimpan berkas snapshot.');
      exportFileId = existingFile.id;
      storedKey = existingFile.storageKey;
      wroteNewBlob = false;
      if (existingFile.storageKey !== storageKey) {
        await storage.delete(storageKey);
      }
    }

    const [snapshot] = await tx
      .insert(periodSnapshotTable)
      .values({
        periodId: input.period.id,
        seq,
        compiled: payload,
        exportFileId,
        createdBy: input.actor.id,
      })
      .returning({ id: periodSnapshotTable.id, createdAt: periodSnapshotTable.createdAt });

    if (!snapshot) throw new DomainError('UNEXPECTED', 'Gagal menyimpan snapshot periode.');

    return {
      id: snapshot.id,
      periodId: input.period.id,
      seq,
      exportFileId,
      storageKey: storedKey,
      payload,
      createdAt: snapshot.createdAt,
    };
  } catch (error) {
    if (wroteNewBlob) {
      await storage.delete(storageKey).catch(() => undefined);
    }
    throw error;
  }
}
