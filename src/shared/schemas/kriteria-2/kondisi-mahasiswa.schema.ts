import { z } from 'zod';
import '../common/zod-error-map-id';
import { entryIntentSchema } from '../common/entry-intent.schema';
import { requireOnSubmit } from '../common/require-on-submit';

/**
 * A blank number input arrives as `''`; the column wants `null`. PRD §8.13 marks the three counts
 * "int, ✓" — same blank/null handling as `kualifikasiTendikSchema`'s education counts.
 */
const nullableCount = z
  .union([z.literal(''), z.coerce.number().int().min(0).max(1_000_000)])
  .nullable()
  .default(null)
  .transform((value) => (value === null || value === '' ? null : value));

/**
 * One row of Tabel 2.A.3 Kondisi Jumlah Mahasiswa (PRD §8.13) — type Y by cohort (TS-2..TS),
 * owner Prodi, evidence: optional internal.
 *
 * "Angkatan" (`cohortYearId`) is the instrument's **ID** field — one entry per cohort year, the
 * card a `YearCardList` selection fixes — so it stays required for "Simpan Draf", the same
 * treatment `ewmpSchema` gives `dosenId`. "Mahasiswa Baru" is not a field here: PRD §8.13 marks it
 * "computed" from 2.A.1's verified total, never stored, so it is never sent to the server. The
 * three counts are enforced only on "Ajukan" through `requireOnSubmit`, matching
 * `entityRegistry`'s `mhs_kondisi.requiredOnSubmit`.
 */
export const kondisiMahasiswaSchema = entryIntentSchema
  .extend({
    cohortYearId: z.uuid(),
    aktifTs: nullableCount,
    lulusTs: nullableCount,
    doTs: nullableCount,
  })
  .superRefine(requireOnSubmit(['aktifTs', 'lulusTs', 'doTs']));
