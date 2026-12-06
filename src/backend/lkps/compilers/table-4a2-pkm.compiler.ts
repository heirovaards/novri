import type { CompileCtx, CompiledTableCore } from '@shared/types/table-model.type';
import type { db } from '../../db/client';
import { compileTridharmaTable } from './helpers/compile-tridharma-table';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const LABELS = {
  code: '4.A.2',
  roadmapKind: 'roadmap_pkm' as const,
  dtprColumnLabel: 'Nama DTPR (Sebagai Ketua PkM)',
  judulColumnLabel: 'Judul PkM',
  jenisHibahColumnLabel: 'Jenis Hibah PkM',
  sumberColumnLabel: 'Sumber Dana',
  jumlahJenisHibahFooterLabel: 'Jumlah Jenis Hibah PKM',
  jumlahRowsFooterLabel: 'Jumlah PkM',
  // PRD §8.28's footer order (row count before distinct-Jenis-Hibah count) is the reverse of
  // §8.22's default.
  footerOrder: 'rowsFirst' as const,
};

/** Tabel 4.A.2 PkM DTPR, Hibah dan Pembiayaan PkM (PRD §8.28) — the `pkm` half of `compileTridharmaTable`. */
export async function compileTable4a2Pkm(tx: typeof db | Tx, ctx: CompileCtx): Promise<CompiledTableCore> {
  return compileTridharmaTable(tx, ctx, 'pkm', LABELS);
}
