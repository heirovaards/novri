/** The six Mahasiswa Aktif columns of one 2.A.1 row (PRD §8.11), in the official grouping order. */
export type MahasiswaAktifValues = {
  aktifRegDiterima: string | number | null | undefined;
  aktifRegAfirmasi: string | number | null | undefined;
  aktifRegKk: string | number | null | undefined;
  aktifRplDiterima: string | number | null | undefined;
  aktifRplAfirmasi: string | number | null | undefined;
  aktifRplKk: string | number | null | undefined;
};

/**
 * "Total Mahasiswa Aktif" (PRD §8.11, `[A-01]`): the sum of all six Aktif columns, the same
 * "Afirmasi/Kebutuhan Khusus count separately" shape as `computeTotalMahasiswaBaru`, over the
 * Aktif group instead of the Baru group. The one place this sum exists.
 *
 * Returns `null`, not 0, when all six are absent — an entirely empty draft has no total to show,
 * which is V-01's gap to report.
 */
export function computeTotalMahasiswaAktif(values: MahasiswaAktifValues): number | null {
  const fields = [values.aktifRegDiterima, values.aktifRegAfirmasi, values.aktifRegKk, values.aktifRplDiterima, values.aktifRplAfirmasi, values.aktifRplKk];

  let total = 0;
  let anyPresent = false;
  for (const field of fields) {
    if (field === null || field === undefined || field === '') continue;
    const parsed = Number(field);
    if (Number.isNaN(parsed)) continue;
    anyPresent = true;
    total += parsed;
  }

  return anyPresent ? total : null;
}
