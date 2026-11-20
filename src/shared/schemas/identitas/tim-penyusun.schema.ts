import { z } from 'zod';
import '../common/zod-error-map-id';
import { entryIntentSchema } from '../common/entry-intent.schema';
import { requireOnSubmit } from '../common/require-on-submit';

/** A blank input arrives as `''`; the column wants `null`. See `identitas-pengusul.schema.ts`. */
const nullableText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .default(null)
    .transform((value) => (value === null || value === '' ? null : value));

const nullableDate = nullableText(10).refine((value) => value === null || z.iso.date().safeParse(value).success, 'Tanggal tidak valid.');

/**
 * One member of Identitas Tim Penyusun (PRD §8.3) — type E, period-scoped.
 *
 * "Dosen" is optional and only a convenience: the form pre-fills Nama and NIDN from the picked
 * lecturer, but both are stored on the member row, because the instrument's block prints what was
 * typed and a member need not be a lecturer in the master list at all.
 *
 * "Sudah menandatangani" is internal tracking; the official block leaves "Tanda Tangan" empty for
 * a wet signature.
 */
export const timPenyusunSchema = entryIntentSchema
  .omit({ buktiFileIds: true })
  .extend({
    dosenId: z
      .union([z.literal(''), z.uuid()])
      .nullable()
      .default(null)
      .transform((value) => (value === null || value === '' ? null : value)),
    nama: z.string().trim().min(1).max(200),
    nidn: nullableText(32),
    jabatan: nullableText(255),
    tanggalPengisian: nullableDate,
    sudahTandaTangan: z.boolean().default(false),
  })
  .superRefine(requireOnSubmit(['nidn', 'jabatan', 'tanggalPengisian']));
