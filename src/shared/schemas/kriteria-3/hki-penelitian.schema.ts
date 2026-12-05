import { z } from 'zod';
import '../common/zod-error-map-id';
import { entryIntentSchema } from '../common/entry-intent.schema';
import { requireOnSubmit } from '../common/require-on-submit';

/** A blank select arrives as `''`; the column wants `null`. Same shape `publikasiSchema` uses. */
const nullableUuid = z
  .union([z.literal(''), z.uuid()])
  .nullable()
  .default(null)
  .transform((value) => (value === null || value === '' ? null : value));

/**
 * One row of Tabel 3.C.3 Perolehan HKI (Granted) (PRD §8.26) — type E, year = one of TS-2..TS,
 * owner DTPR, evidence: required. `hki.kind` is not a field here: this form only ever writes
 * the `'penelitian'` side (the `'pkm'` side is Phase 13's `kriteria-4` table, 4.C.3), so the
 * create action sets it directly rather than asking the user.
 *
 * "Judul" and "Nama DTPR" are the instrument's two **ID** fields, so both stay required
 * unconditionally, the same split `publikasiSchema` makes for its own two ID fields.
 * `academicYearId` joins them as required-unconditional too, even though PRD §8.26's own Req
 * column marks it "✓" without "ID": `hkiTable.academicYearId` is `.notNull()` (Phase 06), so a
 * draft with no year picked cannot be inserted at all — same DB-column reasoning
 * `publikasiSchema` documents for its own `academicYearId`. "Jenis HKI" (`jenisId`, nullable in
 * the DB) stays enforced only on "Ajukan" through `requireOnSubmit`. "Penelitian terkait" is
 * genuinely optional per PRD §8.26 (no Req mark) and never goes through `requireOnSubmit`.
 */
export const hkiPenelitianSchema = entryIntentSchema
  .extend({
    judul: z.string().trim().min(1).max(500),
    jenisId: nullableUuid,
    dosenId: z.uuid(),
    academicYearId: z.uuid(),
    tridharmaId: nullableUuid,
  })
  .superRefine(requireOnSubmit(['jenisId']));
