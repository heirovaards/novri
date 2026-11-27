import { z } from 'zod';
import '../common/zod-error-map-id';
import { entryIntentSchema } from '../common/entry-intent.schema';
import { requireOnSubmit } from '../common/require-on-submit';

/**
 * A blank number input arrives as `''`; the column wants `null`. Every count in Tabel 2.A.1 is a
 * plain integer (no "0 allowed" caveat needed — a count is never negative and 0 is a normal
 * answer either way), the same shape `kualifikasiTendikSchema`'s `nullableCount` already uses.
 */
const nullableCount = z
  .union([z.literal(''), z.coerce.number().int().min(0).max(1_000_000)])
  .nullable()
  .default(null)
  .transform((value) => (value === null || value === '' ? null : value));

/**
 * One row of Tabel 2.A.1 Data Mahasiswa (PRD §8.11) — type Y, TS-3..TS, owner Prodi, evidence:
 * optional internal.
 *
 * `academicYearId` is the instrument's **ID** field here, unlike a TS-only entity
 * (`kualifikasiTendikSchema`) where the action pins the year itself: `mhs_data.yearRange` is
 * `'ts3_ts'`, so the card the user picked is what the year actually is, and it stays required even
 * while the entry is a draft — the same treatment `ewmpSchema.dosenId` gets for being the row's own
 * key rather than a reportable field.
 *
 * The sixteen counts (Daya Tampung, the three Pendaftar fields, and the twelve Mahasiswa Baru/Aktif
 * × Reguler/RPL × Diterima/Afirmasi/Kebutuhan Khusus fields) are enforced only on "Ajukan" through
 * `requireOnSubmit`, matching `entityRegistry`'s `mhs_data.requiredOnSubmit`. "Total Mahasiswa Baru"
 * and "Total Mahasiswa Aktif" are not fields here: PRD §8.11 marks them "computed, shown in the
 * form" `[A-01]`, so `computeTotalMahasiswaBaru`/`computeTotalMahasiswaAktif` are the only place
 * they are produced.
 */
export const dataMahasiswaSchema = entryIntentSchema
  .extend({
    academicYearId: z.uuid(),
    dayaTampung: nullableCount,
    pendaftar: nullableCount,
    pendaftarAfirmasi: nullableCount,
    pendaftarKk: nullableCount,
    baruRegDiterima: nullableCount,
    baruRegAfirmasi: nullableCount,
    baruRegKk: nullableCount,
    baruRplDiterima: nullableCount,
    baruRplAfirmasi: nullableCount,
    baruRplKk: nullableCount,
    aktifRegDiterima: nullableCount,
    aktifRegAfirmasi: nullableCount,
    aktifRegKk: nullableCount,
    aktifRplDiterima: nullableCount,
    aktifRplAfirmasi: nullableCount,
    aktifRplKk: nullableCount,
  })
  .superRefine(
    requireOnSubmit([
      'dayaTampung',
      'pendaftar',
      'pendaftarAfirmasi',
      'pendaftarKk',
      'baruRegDiterima',
      'baruRegAfirmasi',
      'baruRegKk',
      'baruRplDiterima',
      'baruRplAfirmasi',
      'baruRplKk',
      'aktifRegDiterima',
      'aktifRegAfirmasi',
      'aktifRegKk',
      'aktifRplDiterima',
      'aktifRplAfirmasi',
      'aktifRplKk',
    ]),
  );
