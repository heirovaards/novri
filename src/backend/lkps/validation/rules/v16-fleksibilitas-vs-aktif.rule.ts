import { eq } from 'drizzle-orm';
import type { RuleViolation } from '@shared/types/action-result.type';
import { loadVerifiedMhsData } from '../../../features/kriteria-2/lib/load-verified-mhs-data';
import { fleksibilitasTahunTable } from '../../../db/tables/fleksibilitas-tahun.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';
import type { Rule } from '../rule.type';

type FleksibilitasRow = { id?: string; bentukId?: string | null; labelCustom?: string | null };

/**
 * V-16 (PRD §10, §8.19): this entry's Jumlah Mahasiswa for a given year must not exceed Total
 * Mahasiswa Aktif of that same year, read from 2.A.1's **verified** row via `loadVerifiedMhsData`
 * — the same source the compiler's "Jumlah Mahasiswa Aktif" derived row reads. A year 2.A.1 has
 * no verified entry for is skipped, not failed (PRD §10's hint), per-year like V-12/V-13. Unlike
 * V-12 (a `warning`, capped at one violation), V-16 is `error` and reports every failing year.
 *
 * The year values live on `fleksibilitas_tahun`, not on the entity row itself — `saveEntry` writes
 * children before running rules, so this row's own children are already persisted by the time
 * this check runs (same timing V-12/V-13/V-15 rely on).
 */
export const ruleV16FleksibilitasVsAktif: Rule = {
  id: 'V-16',
  severity: 'error',
  appliesTo: ['fleksibilitas'],
  check: async (ctx) => {
    const row = ctx.row as FleksibilitasRow;
    if (!row.id) return null;

    const years = [ctx.period.ts2, ctx.period.ts1, ctx.period.ts];
    const [yearValues, verified, refLabel] = await Promise.all([
      ctx.tx.select().from(fleksibilitasTahunTable).where(eq(fleksibilitasTahunTable.fleksibilitasId, row.id)),
      loadVerifiedMhsData(
        ctx.tx,
        ctx.prodiId,
        years.map((year) => year.id),
      ),
      row.bentukId
        ? ctx.tx
            .select({ label: refOptionTable.label })
            .from(refOptionTable)
            .where(eq(refOptionTable.id, row.bentukId))
            .then((rows) => rows[0]?.label ?? null)
        : Promise.resolve(null),
    ]);

    const bentukLabel = refLabel ?? row.labelCustom ?? 'Bentuk pembelajaran ini';
    const byYear = new Map(yearValues.map((value) => [value.academicYearId, value.jumlah]));

    const violations: RuleViolation[] = [];
    for (const year of years) {
      const comparator = verified[year.id];
      if (!comparator) continue;

      const jumlah = byYear.get(year.id);
      if (jumlah === undefined || jumlah <= comparator.totalAktif) continue;

      violations.push({ ruleId: 'V-16', severity: 'error', message: `Jumlah mahasiswa ${bentukLabel} ${year.label} (${jumlah}) melebihi mahasiswa aktif (${comparator.totalAktif}).` });
    }

    return violations.length > 0 ? violations : null;
  },
};
