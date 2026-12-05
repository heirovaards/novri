import { describe, expect, it } from 'vitest';
import type { ResolvedPeriod } from '@shared/types/period.type';
import type { RuleCtx } from '../rule.type';
import { ruleV14LulusanConsistency } from './v14-lulusan-consistency.rule';

function ctxFor(row: Record<string, unknown>): RuleCtx {
  return { tx: undefined as unknown as RuleCtx['tx'], prodiId: 'prodi-1', period: undefined as unknown as ResolvedPeriod, entityType: 'lulusan', row, evidence: {}, settings: { ewmpSksRange: { min: 12, max: 16 } } };
}

const validRow = { jumlahLulusan: 50, jumlahTerlacak: 40, infokom: 20, nonInfokom: 20, multinasional: 5, nasional: 30, wirausaha: 5 };

describe('ruleV14LulusanConsistency', () => {
  it('passes when every comparison stays within its bound', async () => {
    expect(await ruleV14LulusanConsistency.check(ctxFor(validRow))).toBeNull();
  });

  it('fails when Jumlah Terlacak exceeds Jumlah Lulusan', async () => {
    const violations = await ruleV14LulusanConsistency.check(ctxFor({ ...validRow, jumlahTerlacak: 60 }));
    expect(violations).toEqual([{ ruleId: 'V-14', severity: 'error', field: 'jumlahTerlacak', message: 'Jumlah lulusan yang terlacak (60) melebihi jumlah lulusan (50).' }]);
  });

  it('fails when Infokom + NON Infokom exceeds Jumlah Terlacak', async () => {
    const violations = await ruleV14LulusanConsistency.check(ctxFor({ ...validRow, infokom: 30, nonInfokom: 30 }));
    expect(violations).toMatchObject([{ ruleId: 'V-14', field: 'infokom', message: 'Profesi kerja bidang Infokom dan NON Infokom (60) melebihi jumlah lulusan yang terlacak (40).' }]);
  });

  it('fails when the three lingkup fields exceed Jumlah Terlacak', async () => {
    const violations = await ruleV14LulusanConsistency.check(ctxFor({ ...validRow, multinasional: 20, nasional: 20, wirausaha: 20 }));
    expect(violations).toMatchObject([{ ruleId: 'V-14', field: 'multinasional', message: 'Lingkup tempat kerja (multinasional, nasional, wirausaha) (60) melebihi jumlah lulusan yang terlacak (40).' }]);
  });

  it('reports every failing comparison at once', async () => {
    const violations = await ruleV14LulusanConsistency.check(ctxFor({ jumlahLulusan: 10, jumlahTerlacak: 20, infokom: 15, nonInfokom: 15, multinasional: 15, nasional: 15, wirausaha: 15 }));
    expect(violations).toHaveLength(3);
  });

  it('leaves a missing operand to V-01 rather than comparing against nothing', async () => {
    expect(await ruleV14LulusanConsistency.check(ctxFor({ jumlahLulusan: null, jumlahTerlacak: 40, infokom: 20, nonInfokom: 20, multinasional: 5, nasional: 30, wirausaha: 5 }))).toBeNull();
  });
});
