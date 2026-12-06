import type { CompileCtx, CompiledTableCore } from '@shared/types/table-model.type';
import type { db } from '../../db/client';
import { compilePrasaranaTable } from './helpers/compile-prasarana-table';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Tabel 4.A.1 Sarana dan Prasarana PkM (PRD §8.27) — the `pkm` half of `compilePrasaranaTable`. */
export async function compileTable4a1SaranaPkm(tx: typeof db | Tx, ctx: CompileCtx): Promise<CompiledTableCore> {
  return compilePrasaranaTable(tx, ctx, 'pkm');
}
