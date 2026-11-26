import type { CompileCtx, CompiledTableCore } from '@shared/types/table-model.type';
import type { db } from '../../db/client';
import { compileDanaTable } from './helpers/compile-dana-table';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Tabel 1.A.2 Sumber Pendanaan UPPS/PS (PRD §8.6) — the `sumber` half of `compileDanaTable`. */
export async function compileTable1a2SumberDana(tx: typeof db | Tx, ctx: CompileCtx): Promise<CompiledTableCore> {
  return compileDanaTable(tx, ctx, 'sumber');
}
