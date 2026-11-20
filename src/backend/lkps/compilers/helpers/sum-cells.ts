import type { Cell } from '@shared/types/table-model.type';

/**
 * A footer "Jumlah" cell over a column of numbers. A column where every value is absent sums to
 * `null`, not 0: the instrument's footers print "—" when there is nothing to add up, and a 0
 * would claim the prodi reported zero.
 */
export function sumCells(values: (number | null | undefined)[], kind: Cell['kind'] = 'int'): Cell {
  const present = values.filter((value): value is number => typeof value === 'number');
  if (present.length === 0) return { v: null, kind, align: 'right', bold: true };
  return { v: present.reduce((total, value) => total + value, 0), kind, align: 'right', bold: true };
}
