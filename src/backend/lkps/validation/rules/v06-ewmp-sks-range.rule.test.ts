import { describe, expect, it } from 'vitest';
import type { ResolvedPeriod } from '@shared/types/period.type';
import type { ProdiSettings } from '@shared/types/prodi-settings.type';
import type { RuleCtx } from '../rule.type';
import { ruleV06EwmpSksRange } from './v06-ewmp-sks-range.rule';

function ctxFor(row: Record<string, unknown>, settings: ProdiSettings): RuleCtx {
  return { tx: undefined as unknown as RuleCtx['tx'], prodiId: 'prodi-1', period: undefined as unknown as ResolvedPeriod, entityType: 'ewmp', row, evidence: {}, settings };
}

const defaultSettings: ProdiSettings = { ewmpSksRange: { min: 12, max: 16 } };

function sks(total: number): Record<string, unknown> {
  return { sksPsSendiri: String(total), sksPsLainPtSendiri: '0', sksPtLain: '0', sksPenelitian: '0', sksPkm: '0', sksManPtSendiri: '0', sksManPtLain: '0' };
}

describe('ruleV06EwmpSksRange', () => {
  it('passes within the default range, inclusive of both boundaries', async () => {
    expect(await ruleV06EwmpSksRange.check(ctxFor(sks(12), defaultSettings))).toBeNull();
    expect(await ruleV06EwmpSksRange.check(ctxFor(sks(16), defaultSettings))).toBeNull();
  });

  it('warns below the range', async () => {
    expect(await ruleV06EwmpSksRange.check(ctxFor(sks(11), defaultSettings))).toEqual({ ruleId: 'V-06', severity: 'warning', message: 'Total SKS 11 di luar rentang 12–16.' });
  });

  it('warns above the range', async () => {
    expect(await ruleV06EwmpSksRange.check(ctxFor(sks(17), defaultSettings))).toEqual({ ruleId: 'V-06', severity: 'warning', message: 'Total SKS 17 di luar rentang 12–16.' });
  });

  it('reads a Kaprodi-configured range instead of the default', async () => {
    const narrower: ProdiSettings = { ewmpSksRange: { min: 14, max: 14 } };
    expect(await ruleV06EwmpSksRange.check(ctxFor(sks(12), narrower))).toEqual({ ruleId: 'V-06', severity: 'warning', message: 'Total SKS 12 di luar rentang 14–14.' });
    expect(await ruleV06EwmpSksRange.check(ctxFor(sks(14), narrower))).toBeNull();
  });

  it('is silent on an entirely empty row', async () => {
    const empty = { sksPsSendiri: null, sksPsLainPtSendiri: null, sksPtLain: null, sksPenelitian: null, sksPkm: null, sksManPtSendiri: null, sksManPtLain: null };
    expect(await ruleV06EwmpSksRange.check(ctxFor(empty, defaultSettings))).toBeNull();
  });
});
