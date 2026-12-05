import type { db } from '../../../db/client';
import { kerjasamaDanaTable } from '../../../db/tables/kerjasama-dana.table';
import { saveYearValues } from '../../kriteria-2/lib/save-year-values';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Makes `kerjasama_dana` match the form's Pendanaan grid exactly — `saveEntry`'s `children`
 * callback. A thin wrapper over the existing generic `saveYearValues`, not a reimplementation:
 * `kerjasama` has only this one child table (no Ketua/Anggota/Mahasiswa, unlike `tridharma`).
 */
export async function saveKerjasamaDana(tx: Tx, kerjasamaId: string, pendanaan: Record<string, number | null>): Promise<void> {
  await saveYearValues(tx, kerjasamaDanaTable, 'kerjasamaId', kerjasamaId, pendanaan);
}
