import { z } from 'zod';
import '../common/zod-error-map-id';
import { jenisProgramValues } from '@shared/constants/jenis-program-values';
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

const nullableUuid = z
  .union([z.literal(''), z.uuid()])
  .nullable()
  .default(null)
  .transform((value) => (value === null || value === '' ? null : value));

/**
 * One row of Daftar Program Studi di UPPS (PRD §8.2) — type E, period-scoped.
 *
 * "Jenis Program" and "Nama Program Studi" are the instrument's **ID** fields and stay required
 * for "Simpan Draf"; the rest are enforced on "Ajukan".
 *
 * `jumlahMahasiswaTs` is accepted here for the ordinary rows, where the user types it. On the row
 * flagged "Program studi ini" the instrument derives it from Tabel 2.A.1, so the action overwrites
 * whatever arrives with `resolveJumlahMahasiswaTs()` and the form shows a read-only field.
 *
 * The "at most one Program studi ini per period" rule is V-24's; `assertSingleSelfProgram` reports
 * it before the write, because the partial unique index on the table would otherwise raise first.
 */
export const programStudiUppsSchema = entryIntentSchema
  .omit({ buktiFileIds: true })
  .extend({
    jenisProgram: z.enum(jenisProgramValues),
    namaPs: z.string().trim().min(1).max(255),
    peringkatId: nullableUuid,
    skNomor: nullableText(255),
    skTanggal: nullableDate,
    tanggalKadaluarsa: nullableDate,
    isSelf: z.boolean().default(false),
    jumlahMahasiswaTs: z
      .union([z.literal(''), z.coerce.number().int().min(0).max(1_000_000)])
      .nullable()
      .default(null)
      .transform((value) => (value === null || value === '' ? null : value)),
  })
  .superRefine(requireOnSubmit(['peringkatId', 'skNomor', 'skTanggal', 'tanggalKadaluarsa']))
  // "Jumlah Mahasiswa saat TS" is required on "Ajukan", but only on the rows the user types it
  // on: the flagged row derives it, so the form has no input for it and demanding one here would
  // put "Wajib diisi." on a field nobody can fill. V-01 still checks the stored value, which is
  // what refuses the flagged row while the derivation is unavailable.
  .superRefine((value, ctx) => {
    if (value.intent !== 'submit' || value.isSelf) return;
    if (value.jumlahMahasiswaTs === null) ctx.addIssue({ code: 'custom', message: 'Wajib diisi.', path: ['jumlahMahasiswaTs'] });
  });
