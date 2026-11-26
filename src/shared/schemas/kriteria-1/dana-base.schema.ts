import { z } from 'zod';
import '../common/zod-error-map-id';
import { entryIntentSchema } from '../common/entry-intent.schema';
import { yearValuesSchema } from '../common/year-values.schema';

/** A blank select/text input arrives as `''`; the column wants `null`. */
const nullableUuid = z
  .union([z.literal(''), z.uuid()])
  .nullable()
  .default(null)
  .transform((value) => (value === null || value === '' ? null : value));

const nullableLabel = z
  .string()
  .trim()
  .max(255)
  .nullable()
  .default(null)
  .transform((value) => (value === null || value === '' ? null : value));

/**
 * The one shape behind Tabel 1.A.2 (Sumber Pendanaan, PRD §8.6) and 1.A.3 (Penggunaan Dana, PRD
 * §8.7) — the phase file's "one schema shape, two forms". `sumberDanaSchema` and
 * `penggunaanDanaSchema` both re-export this unchanged; only the action that writes `kind` and the
 * ref list (`sumber_dana` / `penggunaan_dana`) a `RefSelect` reads differ between the two tables.
 *
 * This file is not in TRD §7.5's file list — it exists because `check-single-export` allows
 * exactly one runtime export per file, so the shared object can live in only one of the two named
 * files or in a third one; a third file keeps both named schemas visibly identical rather than
 * one importing from the other.
 *
 * "Sumber/Penggunaan Pendanaan" is the instrument's **ID** field (PRD §8.6 marks it "✓ ID"), so
 * exactly one of `kategoriId` (a `ref_option` pick) or `labelCustom` ("Lainnya" + free text) must
 * be set at all times, draft included — unlike `requiredOnSubmit` fields, which may stay blank
 * until "Ajukan". `years` is the opposite: PRD's "✓ (0 allowed)" means every one of TS-2/TS-1/TS
 * must carry a number (0 is valid) only once the entry is submitted; `saveDanaTahun` already
 * treats a `null` year as "not reported" rather than a reported zero, so that distinction survives
 * past this schema.
 */
export const danaBaseSchema = entryIntentSchema
  .extend({
    kategoriId: nullableUuid,
    labelCustom: nullableLabel,
    years: yearValuesSchema.default({}),
  })
  .superRefine((value, ctx) => {
    const hasRef = value.kategoriId !== null;
    const hasCustom = value.labelCustom !== null;
    if (!hasRef && !hasCustom) ctx.addIssue({ code: 'custom', message: 'Wajib diisi.', path: ['kategoriId'] });
    if (hasRef && hasCustom) ctx.addIssue({ code: 'custom', message: 'Pilih salah satu: referensi atau "Lainnya".', path: ['labelCustom'] });
  })
  .superRefine((value, ctx) => {
    if (value.intent !== 'submit') return;
    const amounts = Object.values(value.years);
    if (amounts.length === 0 || amounts.some((amount) => amount === null)) {
      ctx.addIssue({ code: 'custom', message: 'Jumlah TS-2, TS-1 dan TS wajib diisi (boleh 0).', path: ['years'] });
    }
  });
