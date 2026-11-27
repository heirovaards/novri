import { loadVerifiedMhsData } from '../../kriteria-2/lib/load-verified-mhs-data';
import type { db } from '../../../db/client';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * "Jumlah Mahasiswa saat TS" for the Daftar PS row flagged "Program studi ini".
 *
 * PRD §8.2 derives it from Tabel 2.A.1 — the total Mahasiswa Aktif at TS — and marks it read-only
 * on the form, so the server computes it rather than trusting whatever the client sent. The
 * assumption was isolated here (CLAUDE.md §7.9) until Phase 09 built Tabel 2.A.1; now it reads
 * `loadVerifiedMhsData`, the one cross-table reader of 2.A.1's verified rows. `null` when TS has
 * no verified 2.A.1 entry — the form shows "—" with the hint "Diisi otomatis dari Tabel 2.A.1",
 * and V-01 refuses to let the flagged row be submitted while the number is missing.
 */
export async function resolveJumlahMahasiswaTs(tx: typeof db | Tx, prodiId: string, tsYearId: string): Promise<number | null> {
  const result = await loadVerifiedMhsData(tx, prodiId, [tsYearId]);
  return result[tsYearId]?.totalAktif ?? null;
}
