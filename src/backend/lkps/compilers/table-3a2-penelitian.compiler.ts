import type { CompileCtx, CompiledTableCore } from '@shared/types/table-model.type';
import type { db } from '../../db/client';
import { compileTridharmaTable } from './helpers/compile-tridharma-table';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const LABELS = {
  code: '3.A.2',
  roadmapKind: 'roadmap_penelitian' as const,
  dtprColumnLabel: 'Nama DTPR (Ketua)',
  judulColumnLabel: 'Judul Penelitian',
  jenisHibahColumnLabel: 'Jenis Hibah Penelitian',
  sumberColumnLabel: 'Sumber',
  jumlahJenisHibahFooterLabel: 'Jumlah Jenis Hibah',
  jumlahRowsFooterLabel: 'Jumlah Penelitian',
};

/** Tabel 3.A.2 Penelitian DTPR, Hibah dan Pembiayaan Penelitian (PRD §8.22) — the `penelitian` half of `compileTridharmaTable`. */
export async function compileTable3a2Penelitian(tx: typeof db | Tx, ctx: CompileCtx): Promise<CompiledTableCore> {
  return compileTridharmaTable(tx, ctx, 'penelitian', LABELS);
}
