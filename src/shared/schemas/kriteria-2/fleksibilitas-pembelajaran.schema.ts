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
 * One row of Tabel 2.C Fleksibilitas Dalam Proses Pembelajaran (PRD §8.19) — type E,
 * `year_values`, owner Prodi.
 *
 * "Bentuk Pembelajaran" is the instrument's **ID** field (PRD §8.19 marks it "✓ ID"), the same
 * ref-or-custom union shape as `danaBaseSchema`'s `kategoriId`/`labelCustom`: exactly one of
 * `bentukId` or `labelCustom` must be set at every intent, draft included. Written fresh rather
 * than importing `danaBaseSchema` — the field is named `bentukId` here, not `kategoriId`, and the
 * PRD's own split precedent (`asalMahasiswaSchema` copying rather than coupling to `dana-base
 * .schema.ts`) is the one this phase follows for the same reason. `years` repeats the same
 * submit-only superRefine: PRD §8.19's "✓" with no "(0 allowed)" caveat still permits 0, since the
 * underlying `yearValuesSchema` already allows it — only a blank (`null`) year fails "Ajukan".
 */
export const fleksibilitasPembelajaranSchema = entryIntentSchema
  .extend({
    bentukId: nullableUuid,
    labelCustom: nullableLabel,
    years: yearValuesSchema.default({}),
  })
  .superRefine((value, ctx) => {
    const hasRef = value.bentukId !== null;
    const hasCustom = value.labelCustom !== null;
    if (!hasRef && !hasCustom) ctx.addIssue({ code: 'custom', message: 'Wajib diisi.', path: ['bentukId'] });
    if (hasRef && hasCustom) ctx.addIssue({ code: 'custom', message: 'Pilih salah satu: referensi atau "Lainnya".', path: ['labelCustom'] });
  })
  .superRefine((value, ctx) => {
    if (value.intent !== 'submit') return;
    const amounts = Object.values(value.years);
    if (amounts.length === 0 || amounts.some((amount) => amount === null)) {
      ctx.addIssue({ code: 'custom', message: 'Jumlah mahasiswa TS-2, TS-1 dan TS wajib diisi (boleh 0).', path: ['years'] });
    }
  });
