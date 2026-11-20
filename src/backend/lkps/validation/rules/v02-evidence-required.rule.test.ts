import { describe, expect, it } from 'vitest';
import { entityTypes } from '@shared/constants/entity-types';
import type { EntityType } from '@shared/types/entity-type.type';
import { getEntityConfig } from '../../workflow/get-entity-config';
import type { RuleCtx } from '../rule.type';
import { ruleV02EvidenceRequired } from './v02-evidence-required.rule';

// An entity whose evidence is required but which has no `extraEvidenceCheck`, so the rule needs
// no transaction and the test stays a unit test. Derived from the registry, never hard-coded.
const entityWithRequiredSlot = entityTypes.find((entityType) => {
  const config = getEntityConfig(entityType);
  return config.extraEvidenceCheck === undefined && config.evidenceSlots.some((slot) => slot.required === true);
})!;
const requiredSlots = getEntityConfig(entityWithRequiredSlot).evidenceSlots.filter((slot) => slot.required === true);

function ctxFor(evidence: Record<string, string[]>, entityType: EntityType = entityWithRequiredSlot): RuleCtx {
  return {
    tx: undefined as unknown as RuleCtx['tx'],
    prodiId: 'prodi-1',
    period: undefined as unknown as RuleCtx['period'],
    entityType,
    row: { id: 'entry-1' },
    evidence,
    settings: { ewmpSksRange: { min: 12, max: 16 } },
  };
}

describe('ruleV02EvidenceRequired', () => {
  it('passes when every required slot holds a file', async () => {
    const evidence = Object.fromEntries(requiredSlots.map((slot) => [slot.slot, ['file-1']]));

    expect(ruleV02EvidenceRequired.when?.(ctxFor(evidence))).toBe(true);
    expect(await ruleV02EvidenceRequired.check(ctxFor(evidence))).toBeNull();
  });

  it('reports the empty required slot with PRD §10 wording', async () => {
    const violations = await ruleV02EvidenceRequired.check(ctxFor({}));

    expect(violations).toHaveLength(requiredSlots.length);
    const [first] = [violations].flat();
    expect(first).toMatchObject({ ruleId: 'V-02', severity: 'error', field: requiredSlots[0]!.slot });
    expect(String((first as { message: string }).message)).toContain('wajib diunggah sebelum diajukan.');
  });

  it('does not run for an entity with no evidence slots and no extra check', () => {
    const entityWithout = entityTypes.find((entityType) => {
      const config = getEntityConfig(entityType);
      return config.evidenceSlots.length === 0 && config.extraEvidenceCheck === undefined;
    });
    if (!entityWithout) return;

    expect(ruleV02EvidenceRequired.when?.(ctxFor({}, entityWithout))).toBe(false);
  });

  it('treats a slot whose requirement is a predicate as required only for the rows it names', async () => {
    const entityWithPredicate = entityTypes.find((entityType) =>
      getEntityConfig(entityType).evidenceSlots.some((slot) => typeof slot.required === 'function'),
    );
    if (!entityWithPredicate) return;

    const config = getEntityConfig(entityWithPredicate);
    const predicateSlot = config.evidenceSlots.find((slot) => typeof slot.required === 'function')!;
    const alwaysRequired = Object.fromEntries(config.evidenceSlots.filter((slot) => slot.required === true).map((slot) => [slot.slot, ['file-1']]));

    // A row the predicate says no to: the slot is empty and that is not a violation.
    const ctx = { ...ctxFor(alwaysRequired, entityWithPredicate), row: {} };
    const violations = await ruleV02EvidenceRequired.check(ctx);
    expect([violations].flat().filter(Boolean).some((violation) => violation?.field === predicateSlot.slot)).toBe(false);
  });
});
