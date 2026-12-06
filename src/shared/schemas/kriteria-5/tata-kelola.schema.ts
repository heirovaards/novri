import { z } from 'zod';
import '../common/zod-error-map-id';
import { entryIntentSchema } from '../common/entry-intent.schema';
import { requireOnSubmit } from '../common/require-on-submit';

/** A blank select/text input arrives as `''`; the column wants `null`. See `dana-base.schema.ts`. */
const nullableUuid = z
  .union([z.literal(''), z.uuid()])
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

const nullableEnum = <T extends readonly [string, ...string[]]>(values: T) =>
  z
    .union([z.literal(''), z.enum(values)])
    .nullable()
    .default(null)
    .transform((value) => (value === null || value === '' ? null : value));

/**
 * One row of Tabel 5.1 Sistem Tata Kelola (PRD §8.32) — type E, period-scoped (no year
 * dimension), owner Prodi, evidence: required.
 *
 * "Jenis Tata Kelola" is the instrument's **ID** field (PRD §8.32 marks it "✓ ID"), the same
 * ref-or-custom union shape as `fleksibilitasPembelajaranSchema`'s `bentukId`/`labelCustom`:
 * exactly one of `jenisId`/`jenisCustom` must be set at every intent, draft included. Unlike
 * every other ref-or-custom entity in this codebase, "ID" here does **not** mean unique — PRD
 * §8.32's own note says several systems per Jenis are allowed, and `tata_kelola` is correctly
 * absent from `unique-keys.ts`'s V-22 map (confirmed by reading it, not assumed).
 */
export const tataKelolaSchema = entryIntentSchema
  .extend({
    jenisId: nullableUuid,
    jenisCustom: nullableText(255),
    namaSistem: nullableText(255),
    akses: nullableEnum(['lokal', 'internet']),
    unitPengelola: nullableText(255),
  })
  .superRefine((value, ctx) => {
    const hasRef = value.jenisId !== null;
    const hasCustom = value.jenisCustom !== null;
    if (!hasRef && !hasCustom) ctx.addIssue({ code: 'custom', message: 'Wajib diisi.', path: ['jenisId'] });
    if (hasRef && hasCustom) ctx.addIssue({ code: 'custom', message: 'Pilih salah satu: referensi atau "Lainnya".', path: ['jenisCustom'] });
  })
  .superRefine(requireOnSubmit(['namaSistem', 'akses', 'unitPengelola']));
