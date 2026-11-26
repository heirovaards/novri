import { describe, expect, it } from 'vitest';
import type { ResolvedPeriod } from '@shared/types/period.type';
import type { RuleCtx } from '../rule.type';
import { ruleV05EwmpTotalPositive } from './v05-ewmp-total-positive.rule';

function ctxFor(row: Record<string, unknown>): RuleCtx {
  return {
    tx: undefined as unknown as RuleCtx['tx'],
    prodiId: 'prodi-1',
    period: undefined as unknown as ResolvedPeriod,
    entityType: 'ewmp',
    row,
    evidence: {},
    settings: { ewmpSksRange: { min: 12, max: 16 } },
  };
}

const complete = { sksPsSendiri: '6.00', sksPsLainPtSendiri: '2.00', sksPtLain: '0.00', sksPenelitian: '3.00', sksPkm: '2.00', sksManPtSendiri: '1.00', sksManPtLain: '0.00' };

describe('ruleV05EwmpTotalPositive', () => {
  it('passes when Total SKS is positive', async () => {
    expect(await ruleV05EwmpTotalPositive.check(ctxFor(complete))).toBeNull();
  });

  it('fails when Total SKS is exactly 0', async () => {
    const zero = { sksPsSendiri: '0.00', sksPsLainPtSendiri: '0.00', sksPtLain: '0.00', sksPenelitian: '0.00', sksPkm: '0.00', sksManPtSendiri: '0.00', sksManPtLain: '0.00' };
    expect(await ruleV05EwmpTotalPositive.check(ctxFor(zero))).toEqual({ ruleId: 'V-05', severity: 'error', message: 'Total SKS harus lebih dari 0.' });
  });

  it('leaves an entirely empty row to V-01 rather than reporting it twice', async () => {
    const empty = { sksPsSendiri: null, sksPsLainPtSendiri: null, sksPtLain: null, sksPenelitian: null, sksPkm: null, sksManPtSendiri: null, sksManPtLain: null };
    expect(await ruleV05EwmpTotalPositive.check(ctxFor(empty))).toBeNull();
  });
});
