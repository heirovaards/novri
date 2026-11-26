import { z } from 'zod';
import '../common/zod-error-map-id';
import { entryIntentSchema } from '../common/entry-intent.schema';
import { requireOnSubmit } from '../common/require-on-submit';

/**
 * A blank number input arrives as `''`; the column wants `null`. PRD §8.8 marks all seven SKS
 * fields "dec, req" — fractional, unlike `kualifikasiTendikSchema`'s integer education counts —
 * so this is `nullableCount`'s blank/null handling without the `.int()` constraint.
 */
const nullableDecimal = z
  .union([z.literal(''), z.coerce.number().min(0)])
  .nullable()
  .default(null)
  .transform((value) => (value === null || value === '' ? null : value));

/**
 * One row of Tabel 1.A.4 Rata-rata Beban DTPR per semester (EWMP) pada TS (PRD §8.8) — type E,
 * year = TS, owner DTPR, evidence: optional internal.
 *
 * "Nama DTPR" (`dosenId`) is the instrument's **ID** field — one entry per Dosen per TS year, a
 * DTPR fixed to themselves — so it stays required for "Simpan Draf". The seven SKS fields are
 * enforced only on "Ajukan" through `requireOnSubmit`, matching `entityRegistry`'s
 * `ewmp.requiredOnSubmit`.
 *
 * "Total SKS" is not a field here: PRD §8.8 marks it "computed", never stored, so `computeEwmpTotal`
 * is the only place it is produced — the form's derived display, V-05, V-06 and the compiler all
 * call it rather than summing the seven columns themselves.
 *
 * `academicYearId` is not a field here either: the table is TS-only (`yearRange: 'ts'`), so the
 * action sets it to the active period's TS year rather than asking the user to pick it — the same
 * treatment `academicYearId` gets on `kualifikasiTendikSchema`.
 */
export const ewmpSchema = entryIntentSchema
  .extend({
    dosenId: z.uuid(),
    sksPsSendiri: nullableDecimal,
    sksPsLainPtSendiri: nullableDecimal,
    sksPtLain: nullableDecimal,
    sksPenelitian: nullableDecimal,
    sksPkm: nullableDecimal,
    sksManPtSendiri: nullableDecimal,
    sksManPtLain: nullableDecimal,
  })
  .superRefine(requireOnSubmit(['sksPsSendiri', 'sksPsLainPtSendiri', 'sksPtLain', 'sksPenelitian', 'sksPkm', 'sksManPtSendiri', 'sksManPtLain']));
