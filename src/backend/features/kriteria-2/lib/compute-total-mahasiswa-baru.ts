/** The six Mahasiswa Baru columns of one 2.A.1 row (PRD §8.11), in the official grouping order. */
export type MahasiswaBaruValues = {
  baruRegDiterima: string | number | null | undefined;
  baruRegAfirmasi: string | number | null | undefined;
  baruRegKk: string | number | null | undefined;
  baruRplDiterima: string | number | null | undefined;
  baruRplAfirmasi: string | number | null | undefined;
  baruRplKk: string | number | null | undefined;
};

/**
 * "Total Mahasiswa Baru" (PRD §8.11, `[A-01]`): the sum of all six Baru columns — Afirmasi and
 * Kebutuhan Khusus count separately from Diterima, not as a subset of it. The one place this sum
 * exists; the year-card key number, V-10, V-11 and the compiler's row/footer cells all call this
 * rather than summing the columns themselves.
 *
 * Returns `null`, not 0, when all six are absent — an entirely empty draft has no total to show,
 * which is V-01's gap to report.
 */
export function computeTotalMahasiswaBaru(values: MahasiswaBaruValues): number | null {
  const fields = [values.baruRegDiterima, values.baruRegAfirmasi, values.baruRegKk, values.baruRplDiterima, values.baruRplAfirmasi, values.baruRplKk];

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
