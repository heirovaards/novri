import type { CompileCtx, CompiledTableCore } from '@shared/types/table-model.type';
import type { db } from '../../db/client';
import { compileKerjasamaTable } from './helpers/compile-kerjasama-table';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Tabel 3.C.1 Kerjasama Penelitian (PRD §8.24) — the `penelitian` half of `compileKerjasamaTable`. */
export async function compileTable3c1KerjasamaPenelitian(tx: typeof db | Tx, ctx: CompileCtx): Promise<CompiledTableCore> {
  return compileKerjasamaTable(tx, ctx, 'penelitian');
}
