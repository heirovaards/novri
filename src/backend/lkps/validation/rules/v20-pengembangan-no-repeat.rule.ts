import { and, eq, isNull, ne } from 'drizzle-orm';
import { dosenTable } from '../../../db/tables/dosen.table';
import { pengembanganDtprTable } from '../../../db/tables/pengembangan-dtpr.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';
import type { Rule } from '../rule.type';

type PengembanganRow = { id?: string; dosenId?: string | null; jenisId?: string | null; academicYearId?: string | null };

/**
 * V-20 (PRD §10, §8.23's own note: "Pengisian data tidak berulang"): the same DTPR already has a
 * live row of the same Jenis Pengembangan in a *different* year. At most one violation (the
 * `rule.type.ts` warning invariant) — the first other year found is named, not every one.
 */
export const ruleV20PengembanganNoRepeat: Rule = {
  id: 'V-20',
  severity: 'warning',
  appliesTo: ['pengembangan_dtpr'],
  check: async (ctx) => {
    const row = ctx.row as PengembanganRow;
    if (!row.dosenId || !row.jenisId) return null;

    const conditions = [
      eq(pengembanganDtprTable.prodiId, ctx.prodiId),
      eq(pengembanganDtprTable.dosenId, row.dosenId),
      eq(pengembanganDtprTable.jenisId, row.jenisId),
      isNull(pengembanganDtprTable.deletedAt),
    ];
    if (row.academicYearId) conditions.push(ne(pengembanganDtprTable.academicYearId, row.academicYearId));
    if (row.id) conditions.push(ne(pengembanganDtprTable.id, row.id));

    const [duplicate] = await ctx.tx
      .select({ academicYearId: pengembanganDtprTable.academicYearId })
      .from(pengembanganDtprTable)
      .where(and(...conditions))
      .limit(1);
    if (!duplicate) return null;

    const [dosen] = await ctx.tx.select({ nama: dosenTable.nama }).from(dosenTable).where(eq(dosenTable.id, row.dosenId)).limit(1);
    const [jenis] = await ctx.tx.select({ label: refOptionTable.label }).from(refOptionTable).where(eq(refOptionTable.id, row.jenisId)).limit(1);
    const tahun = ([ctx.period.ts3, ctx.period.ts2, ctx.period.ts1, ctx.period.ts] as const).find((year) => year.id === duplicate.academicYearId)?.label ?? '—';

    return {
      ruleId: 'V-20',
      severity: 'warning' as const,
      field: 'jenisId',
      message: `${dosen?.nama ?? '—'} sudah tercatat untuk ${jenis?.label ?? '—'} pada ${tahun}. Data tidak boleh berulang.`,
    };
  },
};
