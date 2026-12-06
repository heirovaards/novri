import { z } from 'zod';
import '../common/zod-error-map-id';
import { entryIntentSchema } from '../common/entry-intent.schema';
import { requireOnSubmit } from '../common/require-on-submit';

/** A blank select arrives as `''`; the column wants `null`. Same shape `hkiPenelitianSchema` uses. */
const nullableUuid = z
  .union([z.literal(''), z.uuid()])
  .nullable()
  .default(null)
  .transform((value) => (value === null || value === '' ? null : value));

/**
 * One row of Tabel 4.C.3 Perolehan HKI PkM (PRD §8.31) — "identical to §8.26", type E, year = one
 * of TS-2..TS, owner DTPR — the `kind: 'pkm'` twin of `hkiPenelitianSchema`, field-for-field.
 * `hki.kind` is not a field here: this form only ever writes the `'pkm'` side, so the create
 * action sets it directly rather than asking the user. The only real difference from PRD §8.26 is
 * the optional link's own meaning — "PkM terkait" instead of "Penelitian terkait" — which is a
 * picker-source difference in the form (`searchPkmOptionsQuery`, not `searchPenelitianOptionsQuery`),
 * not a schema one: `tridharmaId` stays the shared column either way.
 *
 * "Judul" and "Nama DTPR" are the instrument's two **ID** fields, so both stay required
 * unconditionally, the same split `hkiPenelitianSchema` makes. "Jenis HKI" stays enforced only on
 * "Ajukan" through `requireOnSubmit`. "PkM terkait" is genuinely optional and never goes through it.
 */
export const hkiPkmSchema = entryIntentSchema
  .extend({
    judul: z.string().trim().min(1).max(500),
    jenisId: nullableUuid,
    dosenId: z.uuid(),
    academicYearId: z.uuid(),
    tridharmaId: nullableUuid,
  })
  .superRefine(requireOnSubmit(['jenisId']));
