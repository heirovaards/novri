import type { CompileCtx, TableModel } from '@shared/types/table-model.type';
import type { db } from '../../db/client';
import { compileCriterion } from './compile-criterion';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Every registered official table, criterion by criterion in instrument order — the full LKPS
 * export (FR-13.1) and the submission check (FR-15).
 *
 * Like `compileCriterion`, a table with no compiler yet is skipped rather than failing, so the
 * full export works on a part-built instrument and simply contains fewer sheets.
 */
export async function compileAllTables(tx: typeof db | Tx, ctx: CompileCtx): Promise<TableModel[]> {
  const models: TableModel[] = [];
  for (const criterion of [1, 2, 3, 4, 5, 6] as const) {
    models.push(...(await compileCriterion(tx, criterion, ctx)));
  }
  return models;
}
