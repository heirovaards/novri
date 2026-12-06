import { z } from 'zod';
import '../common/zod-error-map-id';
import { entryIntentSchema } from '../common/entry-intent.schema';
import { requireOnSubmit } from '../common/require-on-submit';
import { yearValuesSchema } from '../common/year-values.schema';

/** A blank select input arrives as `''`; the column wants `null`. */
const nullableUuid = z
  .union([z.literal(''), z.uuid()])
  .nullable()
  .default(null)
  .transform((value) => (value === null || value === '' ? null : value));

const nullableLingkup = z
  .union([z.literal(''), z.enum(['L', 'N', 'I'])])
  .nullable()
  .default(null)
  .transform((value) => (value === null || value === '' ? null : value));

/** A blank number input arrives as `''`; the column wants `null`. */
const nullableDurasi = z
  .union([z.literal(''), z.coerce.number().int().min(1)])
  .nullable()
  .default(null)
  .transform((value) => (value === null || value === '' ? null : value));

/**
 * One row of Tabel 4.A.2 PkM DTPR, Hibah dan Pembiayaan PkM (PRD §8.28) — type E, `year_values`,
 * owner DTPR (Ketua), evidence: required. Fields are identical to 3.A.2 Penelitian's own schema
 * (`penelitianSchema`) field-for-field — PRD §8.28 only renames the Judul/Jenis Hibah/Sumber
 * labels, which live in `PkmForm`/`compileTable4a2Pkm`, not here — so this schema's field names
 * and shape are byte-identical to `penelitianSchema`, same reasoning `compileTridharmaTable`
 * follows for sharing one compiler body across both tables.
 */
export const pkmSchema = entryIntentSchema
  .extend({
    judul: z.string().trim().min(1).max(500),
    ketuaDosenId: z.uuid(),
    /** Excludes the Ketua — checked below; `saveTridharmaChildren` relies on that already holding. */
    anggotaDosenIds: z.array(z.uuid()).default([]),
    mahasiswaIds: z.array(z.uuid()).default([]),
    jenisHibahId: nullableUuid,
    sumberLingkup: nullableLingkup,
    durasiTahun: nullableDurasi,
    /** Keyed by `academic_year.id`; `null` is a blank year, distinct from 0 (PRD §8.28). */
    pendanaan: yearValuesSchema.default({}),
  })
  .superRefine(requireOnSubmit(['jenisHibahId', 'sumberLingkup', 'durasiTahun']))
  .superRefine((value, ctx) => {
    if (value.anggotaDosenIds.includes(value.ketuaDosenId)) {
      ctx.addIssue({ code: 'custom', message: 'Anggota tidak boleh sama dengan Ketua.', path: ['anggotaDosenIds'] });
    }
  });
