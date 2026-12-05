import { z } from 'zod';
import '../common/zod-error-map-id';
import { entryIntentSchema } from '../common/entry-intent.schema';
import { requireOnSubmit } from '../common/require-on-submit';

/** A blank number input arrives as `''`; the column wants `null`. */
const nullableCount = z
  .union([z.literal(''), z.coerce.number().int().min(0).max(1_000_000)])
  .nullable()
  .default(null)
  .transform((value) => (value === null || value === '' ? null : value));

const nullableDecimal = z
  .union([z.literal(''), z.coerce.number().min(0)])
  .nullable()
  .default(null)
  .transform((value) => (value === null || value === '' ? null : value));

const nullableEnum = <T extends readonly [string, ...string[]]>(values: T) =>
  z
    .union([z.literal(''), z.enum(values)])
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
 * One row of Prasarana (PRD §8.21), shared by Tabel 3.A.1, 4.A.1 and 5.2 — type E, not
 * year-bound, owner Prodi, evidence: required.
 *
 * "Nama Prasarana" is the instrument's **ID** field and stays required for "Simpan Draf"
 * (`entityRegistry.prasarana.fields` names it first, matching `uniqueKeys.prasarana`'s own key).
 * "Digunakan untuk" carries PRD's "✓ (at least one)" — required only on "Ajukan", like every
 * other field here through `requireOnSubmit` — so the cross-field "at least one ticked" check is
 * a second `superRefine`, not expressible as a single missing-field check.
 */
export const prasaranaSchema = entryIntentSchema
  .extend({
    nama: z.string().trim().min(1).max(255),
    dayaTampung: nullableCount,
    luasM2: nullableDecimal,
    kepemilikan: nullableEnum(['M', 'W']),
    lisensi: nullableEnum(['L', 'P', 'T']),
    perangkat: nullableText(2000),
    usePenelitian: z.boolean().default(false),
    usePkm: z.boolean().default(false),
    usePendidikan: z.boolean().default(false),
  })
  .superRefine(requireOnSubmit(['dayaTampung', 'luasM2', 'kepemilikan', 'lisensi', 'perangkat']))
  .superRefine((value, ctx) => {
    if (value.intent !== 'submit') return;
    if (!value.usePenelitian && !value.usePkm && !value.usePendidikan) {
      ctx.addIssue({ code: 'custom', message: 'Pilih minimal satu penggunaan.', path: ['usePenelitian'] });
    }
  });
