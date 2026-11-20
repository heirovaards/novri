import type { BodyRow } from '@shared/types/table-model.type';

/**
 * The single row a Nihil table shows instead of its data (PRD §4.7, D-19): "Tidak ada data"
 * centred across every column. The note itself lives on the model, not in this row, because
 * DESIGN §7.6 prints it under the table.
 */
export function buildNihilRow(columnCount: number): BodyRow {
  return { variant: 'derived', cells: [{ v: 'Tidak ada data', align: 'center', colSpan: columnCount }] };
}
