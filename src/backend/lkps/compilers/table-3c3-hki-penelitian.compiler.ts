import type { CompileCtx, CompiledTableCore } from '@shared/types/table-model.type';
import type { db } from '../../db/client';
import { compileHkiTable } from './helpers/compile-hki-table';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Tabel 3.C.3 Perolehan HKI (Granted) (PRD §8.26) — the `penelitian` half of `compileHkiTable`. */
export async function compileTable3c3HkiPenelitian(tx: typeof db | Tx, ctx: CompileCtx): Promise<CompiledTableCore> {
  return compileHkiTable(tx, ctx, 'penelitian');
}
