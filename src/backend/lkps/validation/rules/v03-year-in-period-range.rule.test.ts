import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { entityTypes } from '@shared/constants/entity-types';
import type { EntityType } from '@shared/types/entity-type.type';
import type { ResolvedPeriod } from '@shared/types/period.type';
import { getEntityConfig } from '../../workflow/get-entity-config';
import type { RuleCtx } from '../rule.type';
import { ruleV03YearInPeriodRange } from './v03-year-in-period-range.rule';

const period: ResolvedPeriod = {
  id: randomUUID(),
  status: 'open',
  instrumentVersion: '2.1',
  createdAt: new Date(),
  lockedAt: null,
  ts3: { id: randomUUID(), label: 'TS-3', startYear: 2022 },
  ts2: { id: randomUUID(), label: 'TS-2', startYear: 2023 },
  ts1: { id: randomUUID(), label: 'TS-1', startYear: 2024 },
  ts: { id: randomUUID(), label: 'TS', startYear: 2025 },
};

const yearAnchored = entityTypes.find((entityType) => getEntityConfig(entityType).anchor === 'year')!;

function ctxFor(row: Record<string, unknown>, entityType: EntityType = yearAnchored): RuleCtx {
  return {
    tx: undefined as unknown as RuleCtx['tx'],
    prodiId: 'prodi-1',
    period,
    entityType,
    row,
    evidence: {},
    settings: { ewmpSksRange: { min: 12, max: 16 } },
  };
}

describe('ruleV03YearInPeriodRange', () => {
  it('passes for TS, which every year range includes', async () => {
    expect(ruleV03YearInPeriodRange.when?.(ctxFor({ academicYearId: period.ts.id }))).toBe(true);
    expect(await ruleV03YearInPeriodRange.check(ctxFor({ academicYearId: period.ts.id }))).toBeNull();
  });

  it('reports a year outside the period', async () => {
    const violation = await ruleV03YearInPeriodRange.check(ctxFor({ academicYearId: randomUUID() }));

    expect(violation).toEqual({
      ruleId: 'V-03',
      severity: 'error',
      field: 'academicYearId',
      message: 'Tahun akademik di luar rentang periode aktif.',
    });
  });

  it('reports TS-1 for a TS-only entity and accepts it for a wider range', async () => {
    for (const entityType of entityTypes) {
      const config = getEntityConfig(entityType);
      if (config.anchor !== 'year' || !config.yearRange) continue;

      const result = await ruleV03YearInPeriodRange.check(ctxFor({ academicYearId: period.ts1.id }, entityType));
      expect(result === null).toBe(config.yearRange !== 'ts');
    }
  });

  it('leaves a missing year to V-01 rather than reporting it twice', async () => {
    expect(await ruleV03YearInPeriodRange.check(ctxFor({ academicYearId: null }))).toBeNull();
    expect(await ruleV03YearInPeriodRange.check(ctxFor({}))).toBeNull();
  });

  it('does not run for an entity that is not year-anchored', () => {
    const notYearAnchored = entityTypes.find((entityType) => getEntityConfig(entityType).anchor !== 'year')!;

    expect(ruleV03YearInPeriodRange.when?.(ctxFor({ academicYearId: period.ts.id }, notYearAnchored))).toBe(false);
  });
});
