'use server';

import { and, eq } from 'drizzle-orm';
import { commitImportSchema } from '@shared/schemas/import/commit-import.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { runAction } from '../../../shared/run-action';
import { DomainError } from '../../../shared/domain-error';
import { withActor } from '../../../shared/with-actor';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { dosenTable } from '../../../db/tables/dosen.table';
import { dosenYearTable } from '../../../db/tables/dosen-year.table';
import { importJobTable } from '../../../db/tables/import-job.table';
import { logAppEvent } from '../../audit/lib/log-app-event';
import { listRefOptionsForFormQuery } from '../../master/queries/list-ref-options-for-form.query';
import { getActivePeriodQuery } from '../../period/queries/get-active-period.query';
import { loadImportJob } from '../lib/load-import-job';

type DosenImportRowData = {
  nidn: string;
  nama: string;
  pendidikanTerakhir: string | null;
  jabatanFungsional: string | null;
  isDtpr: boolean;
  jabatanStrukturalLabel: string | null;
};

export async function commitDosenImportAction(input: unknown): Promise<ActionResult<{ inserted: number; updated: number; skipped: number }>> {
  return runAction(async () => {
    const actor = await requireActorCapability('import.run');
    const data = commitImportSchema.parse(input);
    const prodiId = await getCurrentProdiId();

    const job = await loadImportJob(data.jobId, { prodiId, createdBy: actor.id });
    if (job.entity !== 'dosen') throw new DomainError('INVALID_INPUT', 'Berkas impor tidak sesuai.');

    const jabatanStrukturalOptions = await listRefOptionsForFormQuery('jabatan_struktural');
    const jabatanStrukturalByLabel = new Map(jabatanStrukturalOptions.map((option) => [option.label.toLowerCase(), option.id]));
    const activePeriod = await getActivePeriodQuery();
    const tsYearId = activePeriod?.ts.id;

    let inserted = 0;
    let updated = 0;
    let skipped = 0;

    await withActor(actor.id, async (tx) => {
      for (const row of job.rows) {
        if (row.result.outcome === 'error') {
          skipped++;
          continue;
        }

        const fields = row.result.data as DosenImportRowData;
        const jabatanStrukturalId = fields.jabatanStrukturalLabel ? jabatanStrukturalByLabel.get(fields.jabatanStrukturalLabel.toLowerCase()) ?? null : null;

        if (row.result.outcome === 'duplicate') {
          if (!data.updateExisting) {
            skipped++;
            continue;
          }

          const [existing] = await tx.select({ id: dosenTable.id }).from(dosenTable).where(and(eq(dosenTable.prodiId, prodiId), eq(dosenTable.nidn, fields.nidn)));
          if (!existing) {
            skipped++;
            continue;
          }

          await tx
            .update(dosenTable)
            .set({ nama: fields.nama, pendidikanTerakhir: fields.pendidikanTerakhir, jabatanFungsional: fields.jabatanFungsional })
            .where(eq(dosenTable.id, existing.id));

          if (tsYearId) {
            await tx
              .insert(dosenYearTable)
              .values({ dosenId: existing.id, academicYearId: tsYearId, isDtpr: fields.isDtpr, jabatanStrukturalId })
              .onConflictDoUpdate({ target: [dosenYearTable.dosenId, dosenYearTable.academicYearId], set: { isDtpr: fields.isDtpr, jabatanStrukturalId } });
          }
          updated++;
          continue;
        }

        const [created] = await tx
          .insert(dosenTable)
          .values({ prodiId, nidn: fields.nidn, nama: fields.nama, pendidikanTerakhir: fields.pendidikanTerakhir, jabatanFungsional: fields.jabatanFungsional })
          .returning({ id: dosenTable.id });

        if (tsYearId) {
          await tx.insert(dosenYearTable).values({ dosenId: created!.id, academicYearId: tsYearId, isDtpr: fields.isDtpr, jabatanStrukturalId });
        }
        inserted++;
      }

      await tx.delete(importJobTable).where(eq(importJobTable.id, job.id));
      await logAppEvent(tx, { action: 'import', actorUserId: actor.id, entityType: 'dosen', prodiId, meta: { inserted, updated, skipped } });
    });

    return { inserted, updated, skipped };
  });
}
