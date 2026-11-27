import { describe, expect, it } from 'vitest';
import type { ResolvedPeriod } from '@shared/types/period.type';
import type { RuleCtx } from '../rule.type';
import { ruleV11RegulerVsDayaTampung } from './v11-reguler-vs-daya-tampung.rule';

function ctxFor(row: Record<string, unknown>): RuleCtx {
  return { tx: undefined as unknown as RuleCtx['tx'], prodiId: 'prodi-1', period: undefined as unknown as ResolvedPeriod, entityType: 'mhs_data', row, evidence: {}, settings: { ewmpSksRange: { min: 12, max: 16 } } };
}

describe('ruleV11RegulerVsDayaTampung', () => {
  it('passes when Mahasiswa Baru Reguler is within Daya Tampung', async () => {
    expect(await ruleV11RegulerVsDayaTampung.check(ctxFor({ dayaTampung: 100, baruRegDiterima: 80, baruRegAfirmasi: 5, baruRegKk: 2 }))).toBeNull();
  });

  it('warns when Mahasiswa Baru Reguler exceeds Daya Tampung', async () => {
    expect(await ruleV11RegulerVsDayaTampung.check(ctxFor({ dayaTampung: 50, baruRegDiterima: 40, baruRegAfirmasi: 5, baruRegKk: 10 }))).toEqual({
      ruleId: 'V-11',
      severity: 'warning',
      message: 'Mahasiswa baru reguler (55) melebihi daya tampung (50).',
    });
  });

  it('ignores RPL columns, only comparing the Reguler group', async () => {
    expect(await ruleV11RegulerVsDayaTampung.check(ctxFor({ dayaTampung: 50, baruRegDiterima: 30, baruRegAfirmasi: 0, baruRegKk: 0 }))).toBeNull();
  });

  it('leaves a missing field to V-01 rather than comparing against nothing', async () => {
    expect(await ruleV11RegulerVsDayaTampung.check(ctxFor({ dayaTampung: 50, baruRegDiterima: null, baruRegAfirmasi: 5, baruRegKk: 10 }))).toBeNull();
  });
});
