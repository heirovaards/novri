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
 * One row of Tabel 3.A.2 Penelitian DTPR, Hibah dan Pembiayaan Penelitian (PRD §8.22) — type E,
 * `year_values`, owner DTPR (Ketua), evidence: required.
 *
 * "Judul Penelitian" and "Ketua" are the instrument's **ID** fields (PRD §8.22's "✓ ID"), so both
 * stay required in the base shape rather than behind `requireOnSubmit` — the same treatment
 * `ewmpSchema.dosenId` and `prasaranaSchema.nama` give their own ID field. `ketuaDosenId` doubles
 * as `ownerDosenId` (`createPenelitianAction`'s `saveEntry` call), which `assertEntryAccess` needs
 * non-null at every save, draft included. "Jenis Hibah Penelitian", "Sumber" and "Durasi" are
 * plain "✓" fields — required only on "Ajukan", matching `entityRegistry.tridharma
 * .requiredOnSubmit`.
 *
 * "Pendanaan" has no `requireOnSubmit`/`superRefine` of its own: unlike every other `year_values`
 * table so far (which requires every TS-2/TS-1/TS year filled, 0 allowed), PRD §8.22 only asks
 * for "at least one year entered" — V-17a (`ruleV17aTridharmaStructure`) already blocks "Ajukan"
 * without funding, so duplicating that check here would be a second, divergent copy of the same
 * rule rather than a genuine client-side improvement.
 */
export const penelitianSchema = entryIntentSchema
  .extend({
    judul: z.string().trim().min(1).max(500),
    ketuaDosenId: z.uuid(),
    /** Excludes the Ketua — checked below; `saveTridharmaChildren` relies on that already holding. */
    anggotaDosenIds: z.array(z.uuid()).default([]),
    mahasiswaIds: z.array(z.uuid()).default([]),
    jenisHibahId: nullableUuid,
    sumberLingkup: nullableLingkup,
    durasiTahun: nullableDurasi,
    /** Keyed by `academic_year.id`; `null` is a blank year, distinct from 0 (PRD §8.22). */
    pendanaan: yearValuesSchema.default({}),
  })
  .superRefine(requireOnSubmit(['jenisHibahId', 'sumberLingkup', 'durasiTahun']))
  .superRefine((value, ctx) => {
    if (value.anggotaDosenIds.includes(value.ketuaDosenId)) {
      ctx.addIssue({ code: 'custom', message: 'Anggota tidak boleh sama dengan Ketua.', path: ['anggotaDosenIds'] });
    }
  });
