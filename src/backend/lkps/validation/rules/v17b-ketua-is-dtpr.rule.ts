import { and, eq, inArray } from 'drizzle-orm';
import { dosenTable } from '../../../db/tables/dosen.table';
import { dosenYearTable } from '../../../db/tables/dosen-year.table';
import { tridharmaDanaTable } from '../../../db/tables/tridharma-dana.table';
import { tridharmaDosenTable } from '../../../db/tables/tridharma-dosen.table';
import type { Rule } from '../rule.type';

type TridharmaRow = { id?: string };

/**
 * V-17b (PRD §10): the Ketua is not flagged `dosen_year.is_dtpr` in any year the entry actually
 * has funding in — "any funded year", not TS-2..TS wholesale, per PRD's literal "not flagged DTPR
 * in any funded year". A row with no funding yet (still a draft) has nothing to check against,
 * so it is silent rather than warning about an empty set.
 */
export const ruleV17bKetuaIsDtpr: Rule = {
  id: 'V-17b',
  severity: 'warning',
  appliesTo: ['tridharma'],
  check: async (ctx) => {
    const row = ctx.row as TridharmaRow;
    if (!row.id) return null;

    const [ketua] = await ctx.tx
      .select({ dosenId: tridharmaDosenTable.dosenId })
      .from(tridharmaDosenTable)
      .where(and(eq(tridharmaDosenTable.tridharmaId, row.id), eq(tridharmaDosenTable.peran, 'ketua')))
      .limit(1);
    if (!ketua) return null;

    const fundedYears = await ctx.tx.select({ academicYearId: tridharmaDanaTable.academicYearId }).from(tridharmaDanaTable).where(eq(tridharmaDanaTable.tridharmaId, row.id));
    if (fundedYears.length === 0) return null;

    const [flaggedDtpr] = await ctx.tx
      .select({ id: dosenYearTable.id })
      .from(dosenYearTable)
      .where(
        and(
          eq(dosenYearTable.dosenId, ketua.dosenId),
          inArray(
            dosenYearTable.academicYearId,
            fundedYears.map((year) => year.academicYearId),
          ),
          eq(dosenYearTable.isDtpr, true),
        ),
      )
      .limit(1);
    if (flaggedDtpr) return null;

    const [dosen] = await ctx.tx.select({ nama: dosenTable.nama }).from(dosenTable).where(eq(dosenTable.id, ketua.dosenId)).limit(1);
    return { ruleId: 'V-17b', severity: 'warning' as const, field: 'ketuaDosenId', message: `${dosen?.nama ?? '—'} tidak berstatus DTPR pada tahun pendanaan.` };
  },
};
