import { eq } from 'drizzle-orm';
import type { db } from '../../../db/client';
import { tridharmaDanaTable } from '../../../db/tables/tridharma-dana.table';
import { tridharmaDosenTable } from '../../../db/tables/tridharma-dosen.table';
import { tridharmaMahasiswaTable } from '../../../db/tables/tridharma-mahasiswa.table';
import { saveYearValues } from '../../kriteria-2/lib/save-year-values';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type TridharmaChildrenInput = {
  ketuaDosenId: string;
  /** Excludes the Ketua — the schema's own `superRefine` already guarantees this before it reaches here. */
  anggotaDosenIds: string[];
  mahasiswaIds: string[];
  /** Keyed by `academic_year.id`; `null` means the year was left blank (PRD §8.22: "A blank year prints '—'"). */
  pendanaan: Record<string, number | null>;
};

/**
 * Makes `tridharma_dosen` (Ketua + Anggota), `tridharma_mahasiswa` and `tridharma_dana` match the
 * form exactly for one Penelitian/PkM row — `saveEntry`'s `children` callback, the same full
 * delete-then-insert shape `replaceKepuasanItems` uses for `kepuasan_item`. `kerjasama` shares no
 * code with this: it has only `kerjasama_dana` (see `save-kerjasama-dana.ts`), no Ketua/Anggota/
 * Mahasiswa rows.
 */
export async function saveTridharmaChildren(tx: Tx, tridharmaId: string, input: TridharmaChildrenInput): Promise<void> {
  await tx.delete(tridharmaDosenTable).where(eq(tridharmaDosenTable.tridharmaId, tridharmaId));
  await tx.insert(tridharmaDosenTable).values([
    { tridharmaId, dosenId: input.ketuaDosenId, peran: 'ketua' },
    ...input.anggotaDosenIds.map((dosenId) => ({ tridharmaId, dosenId, peran: 'anggota' as const })),
  ]);

  await tx.delete(tridharmaMahasiswaTable).where(eq(tridharmaMahasiswaTable.tridharmaId, tridharmaId));
  if (input.mahasiswaIds.length > 0) {
    await tx.insert(tridharmaMahasiswaTable).values(input.mahasiswaIds.map((mahasiswaId) => ({ tridharmaId, mahasiswaId })));
  }

  await saveYearValues(tx, tridharmaDanaTable, 'tridharmaId', tridharmaId, input.pendanaan);
}
