import { z } from 'zod';
import '../common/zod-error-map-id';
import { entryIntentSchema } from '../common/entry-intent.schema';
import { requireOnSubmit } from '../common/require-on-submit';

/**
 * A blank number input arrives as `''`; the column wants `null`. Every count in Tabel 2.B.4/2.B.5
 * is a plain integer, the same shape `dataMahasiswaSchema`'s `nullableCount` already uses.
 */
const nullableCount = z
  .union([z.literal(''), z.coerce.number().int().min(0).max(1_000_000)])
  .nullable()
  .default(null)
  .transform((value) => (value === null || value === '' ? null : value));

/**
 * `rataTungguBulan` is PRD §8.17's one "dec" field — fractional, unlike the integer counts around
 * it — so this is `nullableCount`'s blank/null handling without the `.int()` constraint, the same
 * shape `ewmpSchema`'s `nullableDecimal` uses.
 */
const nullableDecimal = z
  .union([z.literal(''), z.coerce.number().min(0)])
  .nullable()
  .default(null)
  .transform((value) => (value === null || value === '' ? null : value));

/**
 * One row of Data Lulusan (PRD §8.17), feeding both Tabel 2.B.4 and Tabel 2.B.5 — type Y,
 * TS-2..TS, owner Prodi, evidence: optional internal.
 *
 * `academicYearId` is the instrument's year field, the same treatment `dataMahasiswaSchema` gives
 * its own: the card the user picked is what the year actually is, so it stays required even while
 * the entry is a draft rather than going through `requireOnSubmit`.
 *
 * The seven data fields are enforced only on "Ajukan" through `requireOnSubmit`, matching
 * `entityRegistry`'s `lulusan.requiredOnSubmit` (minus `academicYearId`, for the reason above).
 */
export const dataLulusanSchema = entryIntentSchema
  .extend({
    academicYearId: z.uuid(),
    jumlahLulusan: nullableCount,
    jumlahTerlacak: nullableCount,
    rataTungguBulan: nullableDecimal,
    infokom: nullableCount,
    nonInfokom: nullableCount,
    multinasional: nullableCount,
    nasional: nullableCount,
    wirausaha: nullableCount,
  })
  .superRefine(requireOnSubmit(['jumlahLulusan', 'jumlahTerlacak', 'rataTungguBulan', 'infokom', 'nonInfokom', 'multinasional', 'nasional', 'wirausaha']));
