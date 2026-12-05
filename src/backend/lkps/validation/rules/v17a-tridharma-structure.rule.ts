import { and, count, eq } from 'drizzle-orm';
import { tridharmaDanaTable } from '../../../db/tables/tridharma-dana.table';
import { tridharmaDosenTable } from '../../../db/tables/tridharma-dosen.table';
import type { Rule } from '../rule.type';

type TridharmaRow = { id?: string; durasiTahun?: number | string | null };

/**
 * V-17a (PRD §10): exactly one Ketua, Durasi ≥ 1, and funding entered for at least one year in
 * TS-2..TS. One shared message for all three (PRD gives a single string): the Ketua count is
 * already enforced twice over by `tridharma_dosen_ketua_key`'s partial unique index and by the
 * form always submitting exactly one, and Durasi ≥ 1 by the schema's own `z.number().int().min(1)`
 * — in practice only the funding condition can ever actually fail by the time a row reaches this
 * rule, but all three stay checked here since nothing elsewhere would catch a row written outside
 * the normal save path (a direct seed, a future migration).
 */
export const ruleV17aTridharmaStructure: Rule = {
  id: 'V-17a',
  severity: 'error',
  appliesTo: ['tridharma'],
  check: async (ctx) => {
    const row = ctx.row as TridharmaRow;
    if (!row.id) return null;

    const [[ketua], [dana]] = await Promise.all([
      ctx.tx
        .select({ value: count() })
        .from(tridharmaDosenTable)
        .where(and(eq(tridharmaDosenTable.tridharmaId, row.id), eq(tridharmaDosenTable.peran, 'ketua'))),
      ctx.tx.select({ value: count() }).from(tridharmaDanaTable).where(eq(tridharmaDanaTable.tridharmaId, row.id)),
    ]);

    const durasi = row.durasiTahun === null || row.durasiTahun === undefined ? null : Number(row.durasiTahun);
    const ketuaCount = Number(ketua?.value ?? 0);
    const hasFunding = Number(dana?.value ?? 0) > 0;

    if (ketuaCount === 1 && durasi !== null && durasi >= 1 && hasFunding) return null;

    return { ruleId: 'V-17a', severity: 'error' as const, field: 'pendanaan', message: 'Isi pendanaan untuk minimal satu tahun dalam periode.' };
  },
};
