import type { ImportRowResult } from '@shared/types/import-preview.type';
import { importJobTable } from '../../../db/tables/import-job.table';
import { db } from '../../../db/client';

const JOB_TTL_MINUTES = 30;

export type ImportJobRow = { row: number; raw: Record<string, string>; result: ImportRowResult };

export async function saveImportJob(params: {
  prodiId: string;
  createdBy: string;
  entity: 'dosen' | 'mahasiswa';
  headers: string[];
  rows: ImportJobRow[];
}): Promise<{ id: string; expiresAt: Date }> {
  const expiresAt = new Date(Date.now() + JOB_TTL_MINUTES * 60 * 1000);

  const [created] = await db
    .insert(importJobTable)
    .values({
      prodiId: params.prodiId,
      entity: params.entity,
      payload: { headers: params.headers, rows: params.rows },
      createdBy: params.createdBy,
      expiresAt,
    })
    .returning({ id: importJobTable.id });

  return { id: created!.id, expiresAt };
}
