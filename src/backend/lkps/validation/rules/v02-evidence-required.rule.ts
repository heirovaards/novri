import { entityTypes } from '@shared/constants/entity-types';
import type { RuleViolation } from '@shared/types/action-result.type';
import { getEntityConfig } from '../../workflow/get-entity-config';
import type { Rule } from '../rule.type';

/**
 * V-02 (PRD §10, D-16): every required evidence slot of the entity holds at least one file.
 *
 * Which slots exist and which are required comes from `EntityConfig.evidenceSlots`; a slot whose
 * `required` is a predicate is required only for rows it returns true for (Tabel 1.B's
 * `bukti_certified`, needed once the certified count is above zero). An entity whose evidence is
 * not a Link Bukti column has no required slot and passes untouched.
 *
 * `extraEvidenceCheck` runs here too: it exists for evidence an entity keeps outside
 * `evidence_link` — `identitas_pengusul`'s three SK period attachments — and nothing else calls it.
 */
export const ruleV02EvidenceRequired: Rule = {
  id: 'V-02',
  severity: 'error',
  appliesTo: [...entityTypes],
  when: (ctx) => {
    const config = getEntityConfig(ctx.entityType);
    return config.evidenceSlots.length > 0 || config.extraEvidenceCheck !== undefined;
  },
  check: async (ctx) => {
    const config = getEntityConfig(ctx.entityType);
    const required = config.evidenceSlots.filter((slot) => (typeof slot.required === 'function' ? slot.required(ctx.row) : slot.required));

    const violations: RuleViolation[] = [];
    for (const slot of required) {
      if ((ctx.evidence[slot.slot] ?? []).length > 0) continue;
      // One slot carries PRD §10's own wording; an entity with several needs to say which one.
      const message = required.length > 1 ? `${slot.label} wajib diunggah sebelum diajukan.` : 'Link Bukti wajib diunggah sebelum diajukan.';
      violations.push({ ruleId: 'V-02', severity: 'error', field: slot.slot, message });
    }

    if (config.extraEvidenceCheck) violations.push(...(await config.extraEvidenceCheck(ctx.tx, ctx.row)));

    return violations.length > 0 ? violations : null;
  },
};
