import { z } from 'zod';
import '../common/zod-error-map-id';
import { jenisProgramValues } from '@shared/constants/jenis-program-values';
import { entryIntentSchema } from '../common/entry-intent.schema';
import { requireOnSubmit } from '../common/require-on-submit';

/**
 * A blank input reaches the server as `''`; the column wants `null`, and a `date` or `integer`
 * column cannot take `''` at all. Every optional field therefore normalises to `null` and is
 * always present in the parsed object, so an update can clear a field the user emptied.
 */
const nullableText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .default(null)
    .transform((value) => (value === null || value === '' ? null : value));

/** `date` columns travel as `YYYY-MM-DD` (TRD §9.4). */
const nullableDate = nullableText(10).refine((value) => value === null || z.iso.date().safeParse(value).success, 'Tanggal tidak valid.');

const nullableUuid = z
  .union([z.literal(''), z.uuid()])
  .nullable()
  .default(null)
  .transform((value) => (value === null || value === '' ? null : value));

/** PRD §8.1: the year the PS first admitted students, between 1900 and the current year. */
const currentYear = new Date().getFullYear();

/**
 * Identitas Pengusul (PRD §8.1) — type S, one row per period, upserted by
 * `saveIdentitasPengusulAction`.
 *
 * Only "Perguruan Tinggi" is marked **ID** in the instrument, so it alone is required while the
 * row is a draft; the other sixteen fields are enforced on "Ajukan" through `requireOnSubmit`,
 * and V-01 re-checks them against the stored row. The three SK attachments are period
 * attachments rather than form fields and are checked by V-02's `extraEvidenceCheck`, so they do
 * not appear here.
 */
export const identitasPengusulSchema = entryIntentSchema
  .omit({ buktiFileIds: true })
  .extend({
    perguruanTinggi: z.string().trim().min(1).max(255),
    upps: nullableText(255),
    jenisProgram: z
      .union([z.literal(''), z.enum(jenisProgramValues)])
      .nullable()
      .default(null)
      .transform((value) => (value === null || value === '' ? null : value)),
    namaPs: nullableText(255),
    alamat: nullableText(5000),
    telepon: nullableText(255),
    email: nullableText(255).refine((value) => value === null || z.email().safeParse(value).success, 'Format e-mail tidak valid.'),
    website: nullableText(500).refine((value) => value === null || z.url().safeParse(value).success, 'Format URL tidak valid.'),
    skPtNomor: nullableText(255),
    skPtTanggal: nullableDate,
    skPtPejabat: nullableText(255),
    skPsNomor: nullableText(255),
    skPsTanggal: nullableDate,
    skPsPejabat: nullableText(255),
    tahunPertama: z
      .union([z.literal(''), z.coerce.number().int().min(1900).max(currentYear)])
      .nullable()
      .default(null)
      .transform((value) => (value === null || value === '' ? null : value)),
    peringkatId: nullableUuid,
    skAkreditasiNomor: nullableText(255),
  })
  .superRefine(
    requireOnSubmit([
      'upps',
      'jenisProgram',
      'namaPs',
      'alamat',
      'telepon',
      'email',
      'website',
      'skPtNomor',
      'skPtTanggal',
      'skPtPejabat',
      'skPsNomor',
      'skPsTanggal',
      'skPsPejabat',
      'tahunPertama',
      'peringkatId',
      'skAkreditasiNomor',
    ]),
  );
