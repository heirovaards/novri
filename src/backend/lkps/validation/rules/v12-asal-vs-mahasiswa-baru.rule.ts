import { and, eq, isNull } from 'drizzle-orm';
import { loadVerifiedMhsData } from '../../../features/kriteria-2/lib/load-verified-mhs-data';
import { mhsAsalTable } from '../../../db/tables/mhs-asal.table';
import { mhsAsalTahunTable } from '../../../db/tables/mhs-asal-tahun.table';
import type { Rule } from '../rule.type';

/**
 * V-12 (PRD §10, §9): the per-year sum of Jumlah Mahasiswa Baru across every live `mhs_asal`
 * entry that is submitted or verified — plus the entry being saved even while it is still a
 * draft, so the warning previews before "Ajukan" — compared with Total Mahasiswa Baru of the
 * same year from 2.A.1 (verified). A year 2.A.1 has no verified entry for is skipped, not
 * warned (`loadVerifiedMhsData` returning `null` for it): the form shows PRD §10's hint instead.
 *
 * At most one violation per entry (`rule.type.ts`'s "warningNotes is keyed by rule id alone"):
 * TS-2, TS-1 and TS are checked in that order and only the first mismatch is reported; a
 * resumed check after fixing it surfaces the next one, if any.
 */
export const ruleV12AsalVsMahasiswaBaru: Rule = {
  id: 'V-12',
  severity: 'warning',
  appliesTo: ['mhs_asal'],
  check: async (ctx) => {
    const years = [ctx.period.ts2, ctx.period.ts1, ctx.period.ts];
    const verified = await loadVerifiedMhsData(
      ctx.tx,
      ctx.prodiId,
      years.map((year) => year.id),
    );

    const currentId = (ctx.row as { id?: string }).id;
    const rows = await ctx.tx
      .select({ id: mhsAsalTable.id, status: mhsAsalTable.status, academicYearId: mhsAsalTahunTable.academicYearId, jumlah: mhsAsalTahunTable.jumlah })
      .from(mhsAsalTahunTable)
      .innerJoin(mhsAsalTable, eq(mhsAsalTahunTable.mhsAsalId, mhsAsalTable.id))
      .where(and(eq(mhsAsalTable.prodiId, ctx.prodiId), isNull(mhsAsalTable.deletedAt)));

    const sums = new Map<string, number>();
    for (const row of rows) {
      if (row.status === 'draft' && row.id !== currentId) continue;
      sums.set(row.academicYearId, (sums.get(row.academicYearId) ?? 0) + row.jumlah);
    }

    for (const year of years) {
      const comparator = verified[year.id];
      if (!comparator) continue;

      const sum = sums.get(year.id) ?? 0;
      if (sum === comparator.totalBaru) continue;

      return { ruleId: 'V-12', severity: 'warning', message: `Jumlah asal mahasiswa ${year.label} (${sum}) berbeda dari total mahasiswa baru di Tabel 2.A.1 (${comparator.totalBaru}).` };
    }

    return null;
  },
};
