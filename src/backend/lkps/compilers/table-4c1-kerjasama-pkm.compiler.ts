import type { CompileCtx, CompiledTableCore } from '@shared/types/table-model.type';
import type { db } from '../../db/client';
import { compileKerjasamaTable } from './helpers/compile-kerjasama-table';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Tabel 4.C.1 Kerjasama PkM (PRD §8.29) — the `pkm` half of `compileKerjasamaTable`. */
export async function compileTable4c1KerjasamaPkm(tx: typeof db | Tx, ctx: CompileCtx): Promise<CompiledTableCore> {
  return compileKerjasamaTable(tx, ctx, 'pkm');
}
