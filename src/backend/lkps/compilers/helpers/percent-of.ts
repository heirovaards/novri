import type { Cell } from '@shared/types/table-model.type';

/**
 * A "Persentase" footer cell. A missing or zero divisor gives `null`, which renders "—": every
 * percentage footer in PRD §8 says so, and dividing by zero would otherwise print Infinity into
 * an official table.
 */
export function percentOf(part: number | null | undefined, whole: number | null | undefined): Cell {
  if (typeof part !== 'number' || typeof whole !== 'number' || whole === 0) return { v: null, kind: 'percent', align: 'right', bold: true };
  return { v: (part / whole) * 100, kind: 'percent', align: 'right', bold: true };
}
