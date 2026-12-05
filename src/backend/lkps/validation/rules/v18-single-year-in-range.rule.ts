import type { Rule } from '../rule.type';

/**
 * V-18 (PRD §10): one of 3.A.3, 3.C.2, 3.C.3, 4.C.2, 4.C.3's own "Tahun Akademik"/"Tahun
 * Terbit"/"Tahun Perolehan" field is missing or outside TS-2..TS. The PRD's own "type from the
 * allowed list" half needs no code here: every one of these entities stores its own type as a DB
 * enum column (`jenis_publikasi`, `tridharma_kind`, `lingkup`) or a `ref_option` FK
 * (`pengembangan_dtpr.jenisId`), so an invalid value cannot reach this row at all. This duplicates
 * part of what V-01 (required) and V-03 (in range) already cover generically, but gives these
 * five tables their own single combined message instead of two different generic ones — the
 * PRD lists V-18 as its own id with its own message, separate from both.
 */
export const ruleV18SingleYearInRange: Rule = {
  id: 'V-18',
  severity: 'error',
  appliesTo: ['publikasi', 'hki', 'diseminasi', 'pengembangan_dtpr'],
  check: (ctx) => {
    const yearId = (ctx.row as { academicYearId?: string | null }).academicYearId;
    const allowed = new Set([ctx.period.ts2.id, ctx.period.ts1.id, ctx.period.ts.id]);

    if (yearId && allowed.has(yearId)) return Promise.resolve(null);
    return Promise.resolve({ ruleId: 'V-18', severity: 'error' as const, field: 'academicYearId', message: 'Pilih satu tahun dalam periode.' });
  },
};
