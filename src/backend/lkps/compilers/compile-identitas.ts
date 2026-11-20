import type { CompileCtx, CompiledTableCore } from '@shared/types/table-model.type';
import type { db } from '../../db/client';
import { compileIdentitasDaftarPs } from './identitas-daftar-ps.compiler';
import { compileIdentitasPengusul } from './identitas-pengusul.compiler';
import { compileIdentitasTimPenyusun } from './identitas-tim-penyusun.compiler';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * The three Identitas sheets, in the order TRD §18 writes them into the workbook: `Identitas`,
 * `Daftar PS`, `Tim Penyusun`.
 *
 * They are `CompiledTableCore`, not `TableModel`: Identitas is not one of the 31 official tables,
 * so it has no table status, no Nihil flag and no per-table stats of its own. A caller that needs
 * a status uses `getIdentitasStatusQuery`, which combines the three parts.
 */
export type IdentitasModels = {
  pengusul: CompiledTableCore;
  daftarPs: CompiledTableCore;
  timPenyusun: CompiledTableCore;
};

/**
 * Identitas, compiled (PRD §8.1–§8.3).
 *
 * This does **not** go through `compilerRegistry`: that registry is keyed by the instrument's 31
 * table codes and Identitas is not one of them, so the three compilers are imported directly.
 *
 * Sequential on purpose — the three share one transaction, whose single connection cannot serve
 * concurrent queries.
 */
export async function compileIdentitas(tx: typeof db | Tx, ctx: CompileCtx): Promise<IdentitasModels> {
  const pengusul = await compileIdentitasPengusul(tx, ctx);
  const daftarPs = await compileIdentitasDaftarPs(tx, ctx);
  const timPenyusun = await compileIdentitasTimPenyusun(tx, ctx);

  return { pengusul, daftarPs, timPenyusun };
}
