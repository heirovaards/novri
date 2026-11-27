import { computeTotalMahasiswaBaru } from '../../../features/kriteria-2/lib/compute-total-mahasiswa-baru';
import type { Rule } from '../rule.type';

type MhsDataRow = Parameters<typeof computeTotalMahasiswaBaru>[0] & { pendaftar?: number | string | null };

/**
 * V-10 (PRD §10, §8.11): Total Mahasiswa Baru must not exceed Pendaftar. Reuses
 * `computeTotalMahasiswaBaru` rather than summing the six columns itself, so A-01's shape changes
 * in one place.
 */
export const ruleV10MahasiswaBaruVsPendaftar: Rule = {
  id: 'V-10',
  severity: 'error',
  appliesTo: ['mhs_data'],
  check: (ctx) => {
    const row = ctx.row as MhsDataRow;
    if (row.pendaftar === null || row.pendaftar === undefined) return Promise.resolve(null);
    const pendaftar = Number(row.pendaftar);
    if (Number.isNaN(pendaftar)) return Promise.resolve(null);

    const totalBaru = computeTotalMahasiswaBaru(row);
    if (totalBaru === null || totalBaru <= pendaftar) return Promise.resolve(null);

    return Promise.resolve({ ruleId: 'V-10', severity: 'error', message: `Total mahasiswa baru (${totalBaru}) melebihi jumlah pendaftar (${pendaftar}).` });
  },
};
