/** The seven SKS columns of one EWMP row, in PRD §8.8's order. */
export type EwmpSksValues = {
  sksPsSendiri: string | number | null | undefined;
  sksPsLainPtSendiri: string | number | null | undefined;
  sksPtLain: string | number | null | undefined;
  sksPenelitian: string | number | null | undefined;
  sksPkm: string | number | null | undefined;
  sksManPtSendiri: string | number | null | undefined;
  sksManPtLain: string | number | null | undefined;
};

/**
 * "Total SKS" (PRD §8.8): the sum of the seven SKS columns. The one place this is computed —
 * the form's `DerivedField`, V-05, V-06 and the compiler's row and footer cells all call this
 * rather than summing the columns themselves.
 *
 * Drizzle's `numeric` columns come back as strings (no `{ mode: 'number' }` was set on `ewmp`),
 * so every value here may arrive as a string regardless of whether it came from the database or
 * a form. Returns `null`, not 0, when all seven are absent — an entirely empty draft has no
 * total to show, which is V-01's gap to report, not V-05's "must be greater than 0".
 */
export function computeEwmpTotal(values: EwmpSksValues): number | null {
  const fields = [values.sksPsSendiri, values.sksPsLainPtSendiri, values.sksPtLain, values.sksPenelitian, values.sksPkm, values.sksManPtSendiri, values.sksManPtLain];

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
