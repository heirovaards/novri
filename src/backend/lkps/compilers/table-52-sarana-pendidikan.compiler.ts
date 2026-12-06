import type { CompileCtx, CompiledTableCore } from '@shared/types/table-model.type';
import type { db } from '../../db/client';
import { compilePrasaranaTable } from './helpers/compile-prasarana-table';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Tabel 5.2 Sarana dan Prasarana Pendidikan (PRD §8.33) — the `pendidikan` half of `compilePrasaranaTable`. */
export async function compileTable52SaranaPendidikan(tx: typeof db | Tx, ctx: CompileCtx): Promise<CompiledTableCore> {
  return compilePrasaranaTable(tx, ctx, 'pendidikan');
}
