/**
 * A date as the official tables print it: DD-MM-YYYY (PRD §8.3).
 *
 * Distinct from `formatDateId`, which produces the UI's "20 Nov 2026" per DESIGN §9.4. A
 * compiled table is read by an accreditation assessor against the instrument's own layout, so it
 * uses the instrument's numeric form rather than the screen's.
 *
 * Dates travel as ISO `YYYY-MM-DD` strings (TRD §9.4), so this reformats the string rather than
 * going through `Date` — parsing a bare date as UTC and formatting it in WIB shifts it a day.
 */
export function formatDateInstrument(value: string | null | undefined): string | null {
  if (!value) return null;

  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return null;

  const [, year, month, day] = match;
  return `${day}-${month}-${year}`;
}
