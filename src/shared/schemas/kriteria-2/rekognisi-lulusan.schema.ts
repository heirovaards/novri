import { z } from 'zod';
import '../common/zod-error-map-id';
import { entryIntentSchema } from '../common/entry-intent.schema';
import { yearValuesSchema } from '../common/year-values.schema';

/** A blank select/text input arrives as `''`; the column wants `null`. See `dana-base.schema.ts`. */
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
 * One row of Tabel 2.D Rekognisi dan Apresiasi Kompetensi Lulusan (PRD §8.20) — type E,
 * `year_values`, owner Prodi.
 *
 * "Sumber Rekognisi" is the instrument's **ID** field, same ref-or-custom union as
 * `danaBaseSchema`'s `kategoriId`/`labelCustom`: exactly one of `sumberId`/`sumberCustom` must be
 * set at all times, draft included. "Jenis Pengakuan Lulusan (Rekognisi)" is **also** marked ID
 * in §8.20 but has no "Lainnya" variant — it is a plain required text field, so `z.string().min(1)`
 * already enforces it unconditionally; no extra superRefine needed for it.
 *
 * Unlike `fleksibilitas`/`mhs_asal`, PRD §8.20 asks for no uniqueness (Sumber + Jenis Pengakuan may
 * repeat across rows), matching `entity-registry.ts`'s `rekognisi` entry, which has no
 * `unique-keys.ts` counterpart.
 *
 * `years`'s submit-only completeness check repeats `danaBaseSchema`'s rather than importing it —
 * same reasoning `asalMahasiswaSchema` gives for the same copy.
 */
export const rekognisiLulusanSchema = entryIntentSchema
  .extend({
    sumberId: nullableUuid,
    sumberCustom: nullableLabel,
    jenisPengakuan: z.string().trim().min(1).max(255),
    years: yearValuesSchema.default({}),
  })
  .superRefine((value, ctx) => {
    const hasRef = value.sumberId !== null;
    const hasCustom = value.sumberCustom !== null;
    if (!hasRef && !hasCustom) ctx.addIssue({ code: 'custom', message: 'Wajib diisi.', path: ['sumberId'] });
    if (hasRef && hasCustom) ctx.addIssue({ code: 'custom', message: 'Pilih salah satu: referensi atau "Lainnya".', path: ['sumberCustom'] });
  })
  .superRefine((value, ctx) => {
    if (value.intent !== 'submit') return;
    const amounts = Object.values(value.years);
    if (amounts.length === 0 || amounts.some((amount) => amount === null)) {
      ctx.addIssue({ code: 'custom', message: 'Jumlah TS-2, TS-1 dan TS wajib diisi (boleh 0).', path: ['years'] });
    }
  });
