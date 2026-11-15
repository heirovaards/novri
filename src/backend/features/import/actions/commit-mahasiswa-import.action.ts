'use server';

import { and, eq } from 'drizzle-orm';
import { commitImportSchema } from '@shared/schemas/import/commit-import.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { runAction } from '../../../shared/run-action';
import { DomainError } from '../../../shared/domain-error';
import { withActor } from '../../../shared/with-actor';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { mahasiswaTable } from '../../../db/tables/mahasiswa.table';
import { importJobTable } from '../../../db/tables/import-job.table';
import { logAppEvent } from '../../audit/lib/log-app-event';
import { loadImportJob } from '../lib/load-import-job';

type MahasiswaImportRowData = {
  nim: string;
  nama: string;
  angkatanYearId: string;
  jalur: 'reguler' | 'rpl';
  isAfirmasi: boolean;
  isKebutuhanKhusus: boolean;
  status: 'aktif' | 'lulus' | 'cuti' | 'mengundurkan_diri' | 'do';
};

export async function commitMahasiswaImportAction(input: unknown): Promise<ActionResult<{ inserted: number; updated: number; skipped: number }>> {
  return runAction(async () => {
    const actor = await requireActorCapability('import.run');
    const data = commitImportSchema.parse(input);
    const prodiId = await getCurrentProdiId();

    const job = await loadImportJob(data.jobId, { prodiId, createdBy: actor.id });
    if (job.entity !== 'mahasiswa') throw new DomainError('INVALID_INPUT', 'Berkas impor tidak sesuai.');

    let inserted = 0;
    let updated = 0;
    let skipped = 0;

    await withActor(actor.id, async (tx) => {
      for (const row of job.rows) {
        if (row.result.outcome === 'error') {
          skipped++;
          continue;
        }

        const fields = row.result.data as MahasiswaImportRowData;

        if (row.result.outcome === 'duplicate') {
          if (!data.updateExisting) {
            skipped++;
            continue;
          }

          const [existing] = await tx.select({ id: mahasiswaTable.id }).from(mahasiswaTable).where(and(eq(mahasiswaTable.prodiId, prodiId), eq(mahasiswaTable.nim, fields.nim)));
          if (!existing) {
            skipped++;
            continue;
          }

          await tx
            .update(mahasiswaTable)
            .set({
              nama: fields.nama,
              angkatanYearId: fields.angkatanYearId,
              jalur: fields.jalur,
              isAfirmasi: fields.isAfirmasi,
              isKebutuhanKhusus: fields.isKebutuhanKhusus,
              status: fields.status,
            })
            .where(eq(mahasiswaTable.id, existing.id));
          updated++;
          continue;
        }

        await tx.insert(mahasiswaTable).values({
          prodiId,
          nim: fields.nim,
          nama: fields.nama,
          angkatanYearId: fields.angkatanYearId,
          jalur: fields.jalur,
          isAfirmasi: fields.isAfirmasi,
          isKebutuhanKhusus: fields.isKebutuhanKhusus,
          status: fields.status,
        });
        inserted++;
      }

      await tx.delete(importJobTable).where(eq(importJobTable.id, job.id));
      await logAppEvent(tx, { action: 'import', actorUserId: actor.id, entityType: 'mahasiswa', prodiId, meta: { inserted, updated, skipped } });
    });

    return { inserted, updated, skipped };
  });
}
