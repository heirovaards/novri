import { z } from 'zod';
import '../common/zod-error-map-id';
import { entryIntentSchema } from '../common/entry-intent.schema';
import { requireOnSubmit } from '../common/require-on-submit';
import { yearValuesSchema } from '../common/year-values.schema';

/** A blank select/picker input arrives as `''`; the column wants `null`. */
const nullableUuid = z
  .union([z.literal(''), z.uuid()])
  .nullable()
  .default(null)
  .transform((value) => (value === null || value === '' ? null : value));

/** A blank number input arrives as `''`; the column wants `null`. */
const nullableDurasi = z
  .union([z.literal(''), z.coerce.number().int().min(1)])
  .nullable()
  .default(null)
  .transform((value) => (value === null || value === '' ? null : value));

/** A blank select input arrives as `''`; the column wants `null`. */
const nullableLingkup = z
  .union([z.literal(''), z.enum(['L', 'N', 'I'])])
  .nullable()
  .default(null)
  .transform((value) => (value === null || value === '' ? null : value));

/**
 * One row of Tabel 4.C.1 Kerjasama PkM (PRD §8.29) — "identical to §8.24", type E, `year_values`,
 * owner DTPR (the creator's own Dosen) or Prodi — the `kind: 'pkm'` twin of
 * `kerjasamaPenelitianSchema`, field-for-field. See that schema's own doc comment for why
 * "Penanggung Jawab (DTPR)" (`dosenId`, becomes `ownerDosenId`) is not required here even though
 * PRD marks it conditionally required: the form enforces it structurally, and `saveEntry`'s
 * `assertEntryAccess` is the server-side backstop for `kerjasama.ownerMode: 'dosen_or_prodi'`.
 *
 * Pendanaan has no entry in `entityRegistry.kerjasama.fields` (the per-year amounts live in the
 * child table `kerjasama_dana`), so PRD's "✓ at least one year entered" note is enforced here,
 * on submit, the same shape `kerjasamaPenelitianSchema` uses.
 */
export const kerjasamaPkmSchema = entryIntentSchema
  .extend({
    judul: z.string().trim().min(1, 'Wajib diisi.').max(500),
    mitraId: z.uuid('Wajib diisi.'),
    dosenId: nullableUuid,
    sumberLingkup: nullableLingkup,
    durasiTahun: nullableDurasi,
    pendanaan: yearValuesSchema.default({}),
  })
  .superRefine(requireOnSubmit(['sumberLingkup', 'durasiTahun']))
  .superRefine((value, ctx) => {
    if (value.intent !== 'submit') return;
    const amounts = Object.values(value.pendanaan);
    if (!amounts.some((amount) => amount !== null)) {
      ctx.addIssue({ code: 'custom', message: 'Isi pendanaan untuk minimal satu tahun.', path: ['pendanaan'] });
    }
  });
