import { z } from 'zod';
import '../common/zod-error-map-id';
import { jabatanFungsionalValues } from '../../constants/jabatan-fungsional-values';
import { pendidikanTerakhirValues } from '../../constants/pendidikan-terakhir-values';
import { entryIntentSchema } from '../common/entry-intent.schema';
import { requireOnSubmit } from '../common/require-on-submit';

/** A blank input arrives as `''`; the column wants `null`. See `program-studi-upps.schema.ts`. */
const nullableText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .default(null)
    .transform((value) => (value === null || value === '' ? null : value));

const nullableUuid = z
  .union([z.literal(''), z.uuid()])
  .nullable()
  .default(null)
  .transform((value) => (value === null || value === '' ? null : value));

const nullableEnum = <T extends readonly [string, ...string[]]>(values: T) =>
  z
    .union([z.literal(''), z.enum(values)])
    .nullable()
    .default(null)
    .transform((value) => (value === null || value === '' ? null : value));

/**
 * Tabel 1.A.1 Pimpinan dan Tupoksi UPPS dan PS (PRD §8.5) — type E, period-scoped, owner Prodi.
 *
 * "Unit Kerja" is the instrument's **ID** field and stays required for "Simpan Draf"; the rest
 * are enforced on "Ajukan" through `requireOnSubmit`, matching `entityRegistry`'s
 * `pimpinan_unit.requiredOnSubmit`.
 *
 * "Dosen" is optional and only ever read by the client to pre-fill "Nama Ketua", "Pendidikan
 * Terakhir" and "Jabatan Fungsional" (`getDosenPrefillAction`) — once filled, those three fields
 * are ordinary editable text/select inputs, never re-synced from the Dosen's current master data,
 * and the compiler reads only the row's own stored columns.
 */
export const pimpinanUnitSchema = entryIntentSchema.extend({
  unitKerja: z.string().trim().min(1).max(255),
  dosenId: nullableUuid,
  namaKetua: nullableText(255),
  periodeJabatan: nullableText(100),
  pendidikanTerakhir: nullableEnum(pendidikanTerakhirValues),
  jabatanFungsional: nullableEnum(jabatanFungsionalValues),
  tupoksi: nullableText(2000),
}).superRefine(requireOnSubmit(['namaKetua', 'periodeJabatan', 'pendidikanTerakhir', 'jabatanFungsional', 'tupoksi']));
