import type { CompileCtx, CompiledTableCore } from '@shared/types/table-model.type';
import type { db } from '../../db/client';
import { compilePrasaranaTable } from './helpers/compile-prasarana-table';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Tabel 3.A.1 Sarana dan Prasarana Penelitian (PRD §8.21) — the `penelitian` half of `compilePrasaranaTable`. */
export async function compileTable3a1SaranaPenelitian(tx: typeof db | Tx, ctx: CompileCtx): Promise<CompiledTableCore> {
  return compilePrasaranaTable(tx, ctx, 'penelitian');
}
