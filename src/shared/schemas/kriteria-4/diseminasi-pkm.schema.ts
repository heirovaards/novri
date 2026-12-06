import { z } from 'zod';
import '../common/zod-error-map-id';
import { entryIntentSchema } from '../common/entry-intent.schema';
import { requireOnSubmit } from '../common/require-on-submit';

/** A blank select input arrives as `''`; the column wants `null`. Same shape `kerjasamaPenelitianSchema` uses. */
const nullableLingkup = z
  .union([z.literal(''), z.enum(['L', 'N', 'I'])])
  .nullable()
  .default(null)
  .transform((value) => (value === null || value === '' ? null : value));

const nullableText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .default(null)
    .transform((value) => (value === null || value === '' ? null : value));

/**
 * One row of Tabel 4.C.2 Diseminasi Hasil PkM (PRD §8.30) — type E, year = one of TS-2..TS, owner
 * DTPR (the linked PkM's current Ketua, never entered here — see `create-diseminasi-pkm.action.ts`).
 *
 * "PkM" (`tridharmaId`) and "Tahun Akademik" (`academicYearId`) are both the instrument's **ID**
 * fields and both back a `diseminasi` DB column that is `NOT NULL` (Phase 06), so both stay
 * required unconditionally, the same treatment `pengembanganDtprSchema` gives `dosenId` — there is
 * no owner without a picked PkM, so a draft cannot exist with this blank either. "Diseminasi Hasil
 * PkM" (`lingkup`) is marked "✓" (no "ID") and its DB column has no `.notNull()`, so it follows
 * `entityRegistry.diseminasi.requiredOnSubmit` instead, the same split `kerjasamaPenelitianSchema`
 * makes for its own `sumberLingkup`.
 *
 * "Bentuk Diseminasi" (`bentuk`) has no PRD checkmark at all — never required, draft or submit.
 */
export const diseminasiPkmSchema = entryIntentSchema
  .extend({
    tridharmaId: z.uuid(),
    lingkup: nullableLingkup,
    academicYearId: z.uuid(),
    bentuk: nullableText(500),
  })
  .superRefine(requireOnSubmit(['lingkup']));
