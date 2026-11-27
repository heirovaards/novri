import { describe, expect, it } from 'vitest';
import type { ResolvedPeriod } from '@shared/types/period.type';
import type { RuleCtx } from '../rule.type';
import { ruleV10MahasiswaBaruVsPendaftar } from './v10-mahasiswa-baru-vs-pendaftar.rule';

function ctxFor(row: Record<string, unknown>): RuleCtx {
  return { tx: undefined as unknown as RuleCtx['tx'], prodiId: 'prodi-1', period: undefined as unknown as ResolvedPeriod, entityType: 'mhs_data', row, evidence: {}, settings: { ewmpSksRange: { min: 12, max: 16 } } };
}

const complete = { pendaftar: 30, baruRegDiterima: 10, baruRegAfirmasi: 2, baruRegKk: 1, baruRplDiterima: 3, baruRplAfirmasi: 0, baruRplKk: 0 };

describe('ruleV10MahasiswaBaruVsPendaftar', () => {
  it('passes when Total Mahasiswa Baru is within Pendaftar', async () => {
    expect(await ruleV10MahasiswaBaruVsPendaftar.check(ctxFor(complete))).toBeNull();
  });

  it('fails when Total Mahasiswa Baru exceeds Pendaftar', async () => {
    expect(await ruleV10MahasiswaBaruVsPendaftar.check(ctxFor({ ...complete, pendaftar: 10 }))).toEqual({
      ruleId: 'V-10',
      severity: 'error',
      message: 'Total mahasiswa baru (16) melebihi jumlah pendaftar (10).',
    });
  });

  it('leaves a missing Pendaftar to V-01 rather than comparing against nothing', async () => {
    expect(await ruleV10MahasiswaBaruVsPendaftar.check(ctxFor({ ...complete, pendaftar: null }))).toBeNull();
  });

  it('leaves an entirely empty Baru group to V-01 rather than reporting it twice', async () => {
    expect(
      await ruleV10MahasiswaBaruVsPendaftar.check(
        ctxFor({ pendaftar: 30, baruRegDiterima: null, baruRegAfirmasi: null, baruRegKk: null, baruRplDiterima: null, baruRplAfirmasi: null, baruRplKk: null }),
      ),
    ).toBeNull();
  });
});
