import type { CompileCtx, TableModel } from '@shared/types/table-model.type';
import type { db } from '../../db/client';
import { lkpsTableRegistry } from '../registry/lkps-table-registry';
import { compileTable } from './compile-table';
import { compilerRegistry } from './compiler-registry';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * One criterion's official tables, in the order the instrument prints them — which is the order
 * `lkpsTableRegistry` is written in.
 *
 * A code with no registered compiler is **skipped**, not an error: while phases 08–14 are in
 * progress a criterion holds a mix of built and unbuilt tables, and a preview that threw would
 * be unusable for the whole criterion because one table of it does not exist yet.
 */
export async function compileCriterion(tx: typeof db | Tx, criterion: 1 | 2 | 3 | 4 | 5 | 6, ctx: CompileCtx): Promise<TableModel[]> {
  const codes = lkpsTableRegistry.filter((table) => table.criterion === criterion).filter((table) => compilerRegistry[`${ctx.period.instrumentVersion}:${table.code}`] !== undefined);

  const models: TableModel[] = [];
  for (const table of codes) {
    // Sequential: these share one transaction, whose single connection cannot serve concurrent
    // queries, and the output order has to stay the instrument's.
    models.push(await compileTable(tx, table.code, ctx));
  }
  return models;
}
