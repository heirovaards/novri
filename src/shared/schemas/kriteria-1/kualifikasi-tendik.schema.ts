import { z } from 'zod';
import '../common/zod-error-map-id';
import { entryIntentSchema } from '../common/entry-intent.schema';
import { requireOnSubmit } from '../common/require-on-submit';

/**
 * A blank number input arrives as `''`; the column wants `null`. PRD §8.9 marks every education
 * count "✓ (0 allowed)", so the check that keeps them required on "Ajukan" has to be
 * `requireOnSubmit`'s blank test (which treats `0` as an answer) rather than a `.min(1)` here.
 */
const nullableCount = z
  .union([z.literal(''), z.coerce.number().int().min(0).max(1_000_000)])
  .nullable()
  .default(null)
  .transform((value) => (value === null || value === '' ? null : value));

const nullableText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .default(null)
    .transform((value) => (value === null || value === '' ? null : value));

/**
 * One row of Tabel 1.A.5 Kualifikasi Tenaga Kependidikan (PRD §8.9) — type E, year = TS, owner
 * Prodi.
 *
 * "Jenis Tenaga Kependidikan" is the instrument's **ID** field (`select(ref jenis_tendik)`, no
 * "Lainnya" free-text variant per PRD §8.9 and the seeded `jenis_tendik` list), so it stays
 * required for "Simpan Draf". The eight education-level counts and "Unit Kerja" are enforced only
 * on "Ajukan" through `requireOnSubmit`.
 *
 * `academicYearId` is not a field here: the table is TS-only (`yearRange: 'ts'`), so the action
 * sets it to the active period's TS year rather than asking the user to pick it — the same
 * treatment `periodId` gets on a period-anchored entity.
 */
export const kualifikasiTendikSchema = entryIntentSchema
  .extend({
    jenisId: z.uuid(),
    nS3: nullableCount,
    nS2: nullableCount,
    nS1: nullableCount,
    nD4: nullableCount,
    nD3: nullableCount,
    nD2: nullableCount,
    nD1: nullableCount,
    nSma: nullableCount,
    unitKerja: nullableText(255),
  })
  .superRefine(requireOnSubmit(['nS3', 'nS2', 'nS1', 'nD4', 'nD3', 'nD2', 'nD1', 'nSma', 'unitKerja']));
