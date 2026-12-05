import type { Cell } from '@shared/types/table-model.type';

/**
 * A footer "Jumlah" cell for a weighted mean (Phase 11, A-09: 2.B.4's waiting-time average
 * weighted by Jumlah Lulusan yang Terlacak). A pair whose weight is absent or `0` contributes to
 * neither the numerator nor the denominator — same "absent is not a zero" convention as
 * `sumCells`/`averageCells`/`percentOf` — and if every pair is excluded this way the result is
 * `null`, not a divide-by-zero, so the cell prints "—".
 */
export function weightedAverage(pairs: { value: number | null | undefined; weight: number | null | undefined }[], kind: Cell['kind'] = 'dec'): Cell {
  let weightedSum = 0;
  let totalWeight = 0;

  for (const { value, weight } of pairs) {
    if (typeof value !== 'number' || typeof weight !== 'number' || weight === 0) continue;
    weightedSum += value * weight;
    totalWeight += weight;
  }

  if (totalWeight === 0) return { v: null, kind, align: 'right', bold: true };
  return { v: weightedSum / totalWeight, kind, align: 'right', bold: true };
}
