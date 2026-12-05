import { z } from 'zod';
import '../common/zod-error-map-id';
import { entryIntentSchema } from '../common/entry-intent.schema';
import { requireOnSubmit } from '../common/require-on-submit';

const nullableText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .default(null)
    .transform((value) => (value === null || value === '' ? null : value));

/**
 * One row of Tabel 3.A.3 Pengembangan DTPR di Bidang Penelitian (PRD §8.23) — type E, year = one
 * of TS-2..TS, owner DTPR, evidence: required.
 *
 * "Nama DTPR" (`dosenId`) and "Tahun Akademik" (`academicYearId`) are both the instrument's **ID**
 * fields and both back a `pengembangan_dtpr` DB column that is `NOT NULL`, so both stay required
 * for "Simpan Draf" — the same treatment `ewmpSchema` gives `dosenId`. "Jenis Pengembangan DTPR"
 * (`jenisId`) is also marked "✓ ID" in the PRD, but unlike `dosenId`/`academicYearId` its DB
 * column is nullable (unlike `kualifikasiTendikSchema`'s `jenisId`, which is `NOT NULL`) — a
 * deliberate difference that lets a DTPR start a row before deciding the Jenis, so this is
 * `requireOnSubmit`-only, matching `entityRegistry`'s `pengembangan_dtpr.requiredOnSubmit`
 * listing `jenisId` but not `dosenId`/`academicYearId` (those two are redundant there, already
 * guaranteed by this schema, the same harmless redundancy `v17a-tridharma-structure.rule.ts`
 * documents for its own double-enforced checks).
 *
 * "Keterangan" has no PRD checkmark at all — never required, draft or submit.
 */
export const pengembanganDtprSchema = entryIntentSchema
  .extend({
    dosenId: z.uuid(),
    academicYearId: z.uuid(),
    jenisId: z.uuid().nullable().default(null),
    keterangan: nullableText(500),
  })
  .superRefine(requireOnSubmit(['jenisId']));
