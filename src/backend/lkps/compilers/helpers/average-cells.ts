import type { Cell } from '@shared/types/table-model.type';

/**
 * A footer "Rata-rata" cell. The divisor is how many values are actually present, so a column
 * with two filled years out of three averages over two — an absent year is not a zero.
 */
export function averageCells(values: (number | null | undefined)[], kind: Cell['kind'] = 'dec'): Cell {
  const present = values.filter((value): value is number => typeof value === 'number');
  if (present.length === 0) return { v: null, kind, align: 'right', bold: true };
  return { v: present.reduce((total, value) => total + value, 0) / present.length, kind, align: 'right', bold: true };
}
