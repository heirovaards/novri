import { z } from 'zod';
import '../common/zod-error-map-id';
import { asalMahasiswaValues } from '@shared/constants/asal-mahasiswa-values';
import { entryIntentSchema } from '../common/entry-intent.schema';
import { yearValuesSchema } from '../common/year-values.schema';

/** A blank input arrives as `''`; the column wants `null`. See `program-studi-upps.schema.ts`. */
const nullableLabel = z
  .string()
  .trim()
  .max(255)
  .nullable()
  .default(null)
  .transform((value) => (value === null || value === '' ? null : value));

const KATEGORI_VALUES = asalMahasiswaValues.map((option) => option.value) as [(typeof asalMahasiswaValues)[number]['value'], ...(typeof asalMahasiswaValues)[number]['value'][]];

/**
 * One row of Tabel 2.A.2 Keragaman Asal Mahasiswa (PRD §8.12) — type E, `year_values`, owner
 * Prodi.
 *
 * "Asal Mahasiswa" is the instrument's **ID** field, a fixed six-value enum (`asalMahasiswaValues`)
 * rather than a `ref_option` pick, so — unlike `dana`'s `kategoriId`/`labelCustom` union — it stays
 * a plain required `z.enum` the same way `unitSpmiSchema`'s `level` does: the column is `notNull`
 * at the database, so there is no "Lainnya" variant and no draft-optional state to model.
 *
 * "Rincian" stays optional free text at every intent (PRD §8.12: no "✓"); its per-category
 * uniqueness is V-22's job (`unique-keys.ts`'s `mhs_asal` entry), not this schema's.
 *
 * `years` repeats `danaBaseSchema`'s submit-only superRefine rather than importing it: the two
 * schemas are structurally identical on this field but the phase 09 PRD keeps `dana-base.schema.ts`
 * untouched (Objective's out-of-scope note), so this copies the check instead of coupling to it.
 */
export const asalMahasiswaSchema = entryIntentSchema
  .extend({
    kategori: z.enum(KATEGORI_VALUES),
    rincian: nullableLabel,
    years: yearValuesSchema.default({}),
  })
  .superRefine((value, ctx) => {
    if (value.intent !== 'submit') return;
    const amounts = Object.values(value.years);
    if (amounts.length === 0 || amounts.some((amount) => amount === null)) {
      ctx.addIssue({ code: 'custom', message: 'Jumlah TS-2, TS-1 dan TS wajib diisi (boleh 0).', path: ['years'] });
    }
  });
