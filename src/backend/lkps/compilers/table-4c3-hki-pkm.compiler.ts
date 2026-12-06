import type { CompileCtx, CompiledTableCore } from '@shared/types/table-model.type';
import type { db } from '../../db/client';
import { compileHkiTable } from './helpers/compile-hki-table';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Tabel 4.C.3 Perolehan HKI PkM (PRD §8.31) — the `pkm` half of `compileHkiTable`. */
export async function compileTable4c3HkiPkm(tx: typeof db | Tx, ctx: CompileCtx): Promise<CompiledTableCore> {
  return compileHkiTable(tx, ctx, 'pkm');
}
