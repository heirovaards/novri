import { z } from 'zod';
import '../common/zod-error-map-id';
import { entryIntentSchema } from '../common/entry-intent.schema';
import { requireOnSubmit } from '../common/require-on-submit';

/**
 * A blank select/input arrives as `''`; the column wants `null`. Shared by every optional-until-
 * submit field below, the same union shape `ewmpSchema`'s `nullableDecimal` uses for its own
 * blank/null handling.
 */
const nullableUuid = z
  .union([z.literal(''), z.uuid()])
  .nullable()
  .default(null)
  .transform((value) => (value === null || value === '' ? null : value));

const nullableJenis = z
  .union([z.literal(''), z.enum(['IB', 'I', 'S1', 'S2', 'S3', 'S4', 'T'])])
  .nullable()
  .default(null)
  .transform((value) => (value === null || value === '' ? null : value));

const nullableText = z
  .union([z.literal(''), z.string().trim().max(500)])
  .nullable()
  .default(null)
  .transform((value) => (value === null || value === '' ? null : value));

/**
 * One row of Tabel 3.C.2 Publikasi Penelitian (PRD §8.25) — type E, year = one of TS-2..TS,
 * owner DTPR, evidence: required.
 *
 * "Nama DTPR" (`dosenId`) and "Judul Publikasi" are the instrument's two **ID** fields, so both
 * stay required unconditionally — the same treatment `ewmpSchema` gives `dosenId`.
 * `academicYearId` joins them as required-unconditional too, even though PRD §8.25's own Req
 * column marks it "✓" without "ID": `publikasiTable.academicYearId` is `.notNull()` (Phase 06),
 * so a draft with no year picked cannot be inserted at all — the DB column, not the PRD table's
 * ID/non-ID split, is what actually decides this, the same reasoning `dataLulusanSchema` already
 * documents for its own `academicYearId`. Unlike EWMP's TS-only `academicYearId`, this one is a
 * field the user genuinely picks (one of TS-2/TS-1/TS), not one the action sets from the active
 * period — this table is a list of many rows per DTPR, not one row per DTPR per TS. `jenis` is
 * nullable in the DB and stays enforced only on "Ajukan", through `requireOnSubmit`. "Penelitian
 * terkait" and "URL / DOI" are genuinely optional per PRD §8.25 (no Req mark at all) and never go
 * through `requireOnSubmit`.
 */
export const publikasiSchema = entryIntentSchema
  .extend({
    dosenId: z.uuid(),
    judul: z.string().trim().min(1).max(500),
    jenis: nullableJenis,
    academicYearId: z.uuid(),
    tridharmaId: nullableUuid,
    urlDoi: nullableText,
  })
  .superRefine(requireOnSubmit(['jenis']));
