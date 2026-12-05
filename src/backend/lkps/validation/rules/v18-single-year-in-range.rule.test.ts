import { describe, expect, it } from 'vitest';
import type { ResolvedPeriod } from '@shared/types/period.type';
import type { RuleCtx } from '../rule.type';
import { ruleV18SingleYearInRange } from './v18-single-year-in-range.rule';

const period: ResolvedPeriod = {
  id: 'period-1',
  status: 'open',
  instrumentVersion: '2.1',
  createdAt: new Date(),
  lockedAt: null,
  ts3: { id: 'ts3', label: 'TS-3', startYear: 2022 },
  ts2: { id: 'ts2', label: 'TS-2', startYear: 2023 },
  ts1: { id: 'ts1', label: 'TS-1', startYear: 2024 },
  ts: { id: 'ts', label: 'TS', startYear: 2025 },
};

function ctxFor(row: Record<string, unknown>): RuleCtx {
  return { tx: undefined as unknown as RuleCtx['tx'], prodiId: 'prodi-1', period, entityType: 'publikasi', row, evidence: {}, settings: {} as RuleCtx['settings'] };
}

describe('ruleV18SingleYearInRange', () => {
  it('passes for a year within TS-2..TS', async () => {
    expect(await ruleV18SingleYearInRange.check(ctxFor({ academicYearId: 'ts1' }))).toBeNull();
  });

  it('flags a missing year', async () => {
    expect(await ruleV18SingleYearInRange.check(ctxFor({ academicYearId: null }))).toEqual({
      ruleId: 'V-18',
      severity: 'error',
      field: 'academicYearId',
      message: 'Pilih satu tahun dalam periode.',
    });
  });

  it('flags a year outside TS-2..TS', async () => {
    expect(await ruleV18SingleYearInRange.check(ctxFor({ academicYearId: 'ts3' }))).toEqual({
      ruleId: 'V-18',
      severity: 'error',
      field: 'academicYearId',
      message: 'Pilih satu tahun dalam periode.',
    });
  });
});
