import { describe, expect, it } from 'vitest';
import { entityTypes } from '@shared/constants/entity-types';
import type { EntityType } from '@shared/types/entity-type.type';
import { getEntityConfig } from '../../workflow/get-entity-config';
import type { RuleCtx } from '../rule.type';
import { ruleV01RequiredFields } from './v01-required-fields.rule';

// Derived from the registry rather than hard-coded, so this tests the rule and not one entity's
// field list — which the registry's own completeness test already covers.
const entityWithRequiredFields = entityTypes.find((entityType) => getEntityConfig(entityType).requiredOnSubmit.length > 0)!;
const config = getEntityConfig(entityWithRequiredFields);

function filledRow(): Record<string, unknown> {
  return Object.fromEntries(config.requiredOnSubmit.map((key) => [key, 'terisi']));
}

/** V-01 reads only `entityType` and `row`; the rest of the context is never touched. */
function ctxFor(row: Record<string, unknown>, entityType: EntityType = entityWithRequiredFields): RuleCtx {
  return {
    tx: undefined as unknown as RuleCtx['tx'],
    prodiId: 'prodi-1',
    period: undefined as unknown as RuleCtx['period'],
    entityType,
    row,
    evidence: {},
    settings: { ewmpSksRange: { min: 12, max: 16 } },
  };
}

describe('ruleV01RequiredFields', () => {
  it('passes when every required field is filled', async () => {
    expect(await ruleV01RequiredFields.check(ctxFor(filledRow()))).toBeNull();
  });

  it('reports one violation per missing field, named by its Indonesian label', async () => {
    const missingKey = config.requiredOnSubmit[0]!;

    const violations = await ruleV01RequiredFields.check(ctxFor({ ...filledRow(), [missingKey]: null }));

    const label = config.fields.find((field) => field.key === missingKey)?.label;
    expect(violations).toEqual([{ ruleId: 'V-01', severity: 'error', field: missingKey, message: `${label} wajib diisi.` }]);
  });

  it('reports every missing field at once, not just the first', async () => {
    const entityWithTwo = entityTypes.find((entityType) => getEntityConfig(entityType).requiredOnSubmit.length > 1);
    if (!entityWithTwo) return;

    const twoKeys = getEntityConfig(entityWithTwo).requiredOnSubmit;
    const violations = await ruleV01RequiredFields.check(ctxFor({}, entityWithTwo));

    expect(violations).toHaveLength(twoKeys.length);
  });

  it('counts an empty string and an empty list as missing, but not 0 or false', async () => {
    const key = config.requiredOnSubmit[0]!;

    expect(await ruleV01RequiredFields.check(ctxFor({ ...filledRow(), [key]: '   ' }))).toHaveLength(1);
    expect(await ruleV01RequiredFields.check(ctxFor({ ...filledRow(), [key]: [] }))).toHaveLength(1);
    expect(await ruleV01RequiredFields.check(ctxFor({ ...filledRow(), [key]: 0 }))).toBeNull();
    expect(await ruleV01RequiredFields.check(ctxFor({ ...filledRow(), [key]: false }))).toBeNull();
  });
});
