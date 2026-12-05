'use server';

import { and, eq, isNull } from 'drizzle-orm';
import type { z } from 'zod';
import { kemampuanLulusanOptions } from '@shared/constants/kemampuan-lulusan-options';
import { kepuasanPenggunaSchema } from '@shared/schemas/kriteria-2/kepuasan-pengguna.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { db } from '../../../db/client';
import { kepuasanItemTable } from '../../../db/tables/kepuasan-item.table';
import { kepuasanSurveyTable } from '../../../db/tables/kepuasan-survey.table';
import { saveEntry } from '../../../lkps/workflow/save-entry';
import type { SaveEntryResult } from '../../../lkps/workflow/save-entry';
import { DomainError } from '../../../shared/domain-error';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { runAction } from '../../../shared/run-action';
import { assertPeriodOpen } from '../../period/lib/assert-period-open';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type KepuasanItems = z.infer<typeof kepuasanPenggunaSchema>['items'];

/** `numeric` columns take a string at the insert boundary, not a number (same gotcha `rataTungguBulan`/`amountRp` already document elsewhere). */
function toDbPercent(value: number | null): string | null {
  return value === null ? null : String(value);
}

/**
 * Makes `kepuasan_item` match `items` exactly for one survey — `saveEntry`'s `children` callback.
 * `items[i]`'s key is always `kemampuanLulusanOptions[i]`, never a client-sent value: the row is
 * positional by the fixed constant, matching `kepuasanPenggunaSchema`'s own `items` shape.
 *
 * A full delete-then-insert of exactly seven rows, not a diff/upsert: the set is always complete
 * together (PRD §8.18's seven fixed rows), so there is nothing to reconcile row by row, the same
 * reasoning `saveDanaTahun` uses for a keyed upsert but simpler here since every key is rewritten
 * every time.
 */
async function replaceKepuasanItems(tx: Tx, surveyId: string, items: KepuasanItems): Promise<void> {
  await tx.delete(kepuasanItemTable).where(eq(kepuasanItemTable.surveyId, surveyId));
  await tx.insert(kepuasanItemTable).values(
    kemampuanLulusanOptions.map((kemampuan, index) => {
      // `kepuasanPenggunaSchema`'s `items` is `.length(7)`, so index `0..6` is always present —
      // `noUncheckedIndexedAccess` cannot see that invariant from the array type alone.
      const item = items[index]!;
      return {
        surveyId,
        kemampuan,
        pctSangatBaik: toDbPercent(item.pctSangatBaik),
        pctBaik: toDbPercent(item.pctBaik),
        pctCukup: toDbPercent(item.pctCukup),
        pctKurang: toDbPercent(item.pctKurang),
        rencanaTindakLanjut: item.rencanaTindakLanjut,
      };
    }),
  );
}

/**
 * Tabel 2.B.6 Kepuasan Pengguna Lulusan (PRD §8.18) — type S anchored to TS, so this one action
 * both creates and updates the year's single `kepuasan_survey` row, mirroring
 * `saveIdentitasPengusulAction`'s upsert-by-key shape: `academicYearId` is pinned here to
 * `period.ts.id`, never taken from the client, the same treatment `periodId` gets there.
 *
 * Gated on `entries.manage_all`: `kepuasan_survey.ownerMode` is `'prodi'`, so a DTPR's
 * `entries.manage_own` could never satisfy `assertEntryAccess` inside `saveEntry` anyway —
 * checking it here turns a DTPR away before any row is read, matching
 * `saveDataMahasiswaAction`'s precedent for a prodi-owned year-anchored entity.
 */
export async function saveKepuasanPenggunaAction(input: unknown): Promise<ActionResult<SaveEntryResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_all');
    const prodiId = await getCurrentProdiId();
    const data = kepuasanPenggunaSchema.parse(input);

    const period = await assertPeriodOpen(db, prodiId);

    // A form opened before TS's row existed carries no id and would insert a second one, which
    // `kepuasan_survey_prodi_academic_year_key` refuses in Postgres. Answering CONFLICT asks for
    // the reload a stale `rowVersion` would have asked for.
    if (!data.id) {
      const [existing] = await db
        .select({ id: kepuasanSurveyTable.id })
        .from(kepuasanSurveyTable)
        .where(and(eq(kepuasanSurveyTable.prodiId, prodiId), eq(kepuasanSurveyTable.academicYearId, period.ts.id), isNull(kepuasanSurveyTable.deletedAt)))
        .limit(1);
      if (existing) throw new DomainError('CONFLICT', 'Data telah diubah oleh pengguna lain. Muat ulang untuk melihat versi terbaru.');
    }

    return saveEntry({
      user: actor,
      entityType: 'kepuasan_survey',
      intent: data.intent,
      id: data.id,
      rowVersion: data.rowVersion,
      values: { academicYearId: period.ts.id, jumlahResponden: data.jumlahResponden },
      children: (tx, surveyId) => replaceKepuasanItems(tx, surveyId, data.items),
      evidence: { bukti: data.buktiFileIds },
      warningNotes: data.warningNotes,
    });
  });
}
