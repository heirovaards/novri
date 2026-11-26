import { describe, expect, it } from 'vitest';
import type { ResolvedPeriod } from '@shared/types/period.type';
import type { RuleCtx } from '../rule.type';
import { ruleV08SpmiAuditorCount } from './v08-spmi-auditor-count.rule';

function ctxFor(row: Record<string, unknown>): RuleCtx {
  return { tx: undefined as unknown as RuleCtx['tx'], prodiId: 'prodi-1', period: undefined as unknown as ResolvedPeriod, entityType: 'spmi_unit', row, evidence: {}, settings: { ewmpSksRange: { min: 12, max: 16 } } };
}

describe('ruleV08SpmiAuditorCount', () => {
  it('passes when certified + non-certified equals the auditor count', async () => {
    expect(await ruleV08SpmiAuditorCount.check(ctxFor({ certified: 2, nonCertified: 3, jumlahAuditor: 5 }))).toBeNull();
  });

  it('fails when the sum is short of the auditor count', async () => {
    expect(await ruleV08SpmiAuditorCount.check(ctxFor({ certified: 1, nonCertified: 1, jumlahAuditor: 5 }))).toEqual({
      ruleId: 'V-08',
      severity: 'error',
      field: 'certified',
      message: 'Jumlah certified + non-certified (2) harus sama dengan jumlah auditor (5).',
    });
  });

  it('passes the all-zero case', async () => {
    expect(await ruleV08SpmiAuditorCount.check(ctxFor({ certified: 0, nonCertified: 0, jumlahAuditor: 0 }))).toBeNull();
  });

  it('leaves a missing count to V-01 rather than comparing against nothing', async () => {
    expect(await ruleV08SpmiAuditorCount.check(ctxFor({ certified: 2, nonCertified: null, jumlahAuditor: 5 }))).toBeNull();
  });
});
