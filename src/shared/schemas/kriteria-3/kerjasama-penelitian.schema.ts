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
 * One row of Tabel 3.C.1 Kerjasama Penelitian (PRD §8.24) — type E, `year_values`, owner DTPR
 * (the creator's own Dosen) or Prodi.
 *
 * "Judul Kerjasama" and "Mitra Kerja Sama" are the instrument's **ID** fields (PRD marks both
 * "✓ ID"), so both stay required for "Simpan Draf" — the same treatment `danaBaseSchema` gives
 * `kategoriId`. "Penanggung Jawab (DTPR)" (`dosenId`, which becomes `ownerDosenId`) is
 * deliberately **not** required here: PRD's own Req column for it is conditional ("✓ for DTPR
 * users (fixed to themselves); optional for Prodi"), not a flat "✓ ID", and that split cannot be
 * a static schema constraint since it depends on who is submitting, not on the data. The form
 * enforces it structurally instead — a DTPR's picker is a disabled box fixed to their own Dosen
 * (never blank), and `saveEntry`'s `assertEntryAccess` is the server-side backstop for a
 * `dosen_or_prodi` entity: a `manage_own`-only actor is refused unless `ownerDosenId` already
 * equals their own, while a `manage_all` actor (Kaprodi/Admin Prodi) may leave it `null`.
 *
 * Sumber and Durasi are plain "✓" fields (no "ID"), so they follow `entityRegistry.kerjasama
 * .requiredOnSubmit` instead — required only once the user tries to "Ajukan".
 *
 * Pendanaan has no entry in `entityRegistry.kerjasama.fields` at all (the per-year amounts live
 * in the child table `kerjasama_dana`, not on this row), so V-01 never checks it, and V-17a's
 * "funding in at least one year" rule applies to `tridharma` only. PRD's own "✓ at least one
 * year entered" note for Pendanaan therefore has to be enforced here, on submit — the same shape
 * `danaBaseSchema`'s own years check uses, except "at least one" rather than "all three
 * required, 0 allowed": a blank year still means "not reported" (PRD §8.24 prints "—"), not 0.
 */
export const kerjasamaPenelitianSchema = entryIntentSchema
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
