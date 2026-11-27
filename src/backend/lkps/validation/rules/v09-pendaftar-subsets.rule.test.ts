import { describe, expect, it } from 'vitest';
import type { ResolvedPeriod } from '@shared/types/period.type';
import type { RuleCtx } from '../rule.type';
import { ruleV09PendaftarSubsets } from './v09-pendaftar-subsets.rule';

function ctxFor(row: Record<string, unknown>): RuleCtx {
  return { tx: undefined as unknown as RuleCtx['tx'], prodiId: 'prodi-1', period: undefined as unknown as ResolvedPeriod, entityType: 'mhs_data', row, evidence: {}, settings: { ewmpSksRange: { min: 12, max: 16 } } };
}

describe('ruleV09PendaftarSubsets', () => {
  it('passes when both subsets are within Pendaftar', async () => {
    expect(await ruleV09PendaftarSubsets.check(ctxFor({ pendaftar: 50, pendaftarAfirmasi: 5, pendaftarKk: 2 }))).toBeNull();
  });

  it('fails when Pendaftar Afirmasi exceeds Pendaftar', async () => {
    expect(await ruleV09PendaftarSubsets.check(ctxFor({ pendaftar: 50, pendaftarAfirmasi: 60, pendaftarKk: 2 }))).toEqual([
      { ruleId: 'V-09', severity: 'error', field: 'pendaftarAfirmasi', message: 'Pendaftar afirmasi/kebutuhan khusus tidak boleh melebihi jumlah pendaftar.' },
    ]);
  });

  it('reports both fields when both exceed Pendaftar', async () => {
    const violations = await ruleV09PendaftarSubsets.check(ctxFor({ pendaftar: 10, pendaftarAfirmasi: 20, pendaftarKk: 30 }));
    expect(violations).toHaveLength(2);
    expect((violations as { field?: string }[]).map((violation) => violation.field)).toEqual(['pendaftarAfirmasi', 'pendaftarKk']);
  });

  it('leaves a missing Pendaftar to V-01 rather than comparing against nothing', async () => {
    expect(await ruleV09PendaftarSubsets.check(ctxFor({ pendaftar: null, pendaftarAfirmasi: 5, pendaftarKk: 2 }))).toBeNull();
  });
});
