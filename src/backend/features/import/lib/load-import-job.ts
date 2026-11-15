import { and, eq, gt } from 'drizzle-orm';
import { importJobTable } from '../../../db/tables/import-job.table';
import { db } from '../../../db/client';
import { DomainError } from '../../../shared/domain-error';
import type { ImportJobRow } from './save-import-job';

export type ImportJob = { id: string; prodiId: string; entity: 'dosen' | 'mahasiswa'; headers: string[]; rows: ImportJobRow[] };

export async function loadImportJob(jobId: string, params: { prodiId: string; createdBy: string }): Promise<ImportJob> {
  const [row] = await db
    .select()
    .from(importJobTable)
    .where(and(eq(importJobTable.id, jobId), eq(importJobTable.prodiId, params.prodiId), eq(importJobTable.createdBy, params.createdBy), gt(importJobTable.expiresAt, new Date())))
    .limit(1);

  if (!row) throw new DomainError('NOT_FOUND', 'Berkas impor tidak ditemukan atau telah berakhir.');

  const payload = row.payload as { headers: string[]; rows: ImportJobRow[] };
  return { id: row.id, prodiId: row.prodiId, entity: row.entity as 'dosen' | 'mahasiswa', headers: payload.headers, rows: payload.rows };
}
