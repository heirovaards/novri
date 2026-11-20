import { entityTypes } from '@shared/constants/entity-types';
import type { RuleViolation } from '@shared/types/action-result.type';
import { getEntityConfig } from '../../workflow/get-entity-config';
import type { Rule } from '../rule.type';

/**
 * V-01 (PRD §10): every field the entity requires on "Ajukan" is filled.
 *
 * The Zod submit refinement catches this while the user is in the form (TRD §14.2); this file is
 * the same check for rows loaded from the database, which is what "Periksa Semua" and table
 * status run. The required keys and their Indonesian labels come from `EntityConfig`, never from
 * a branch on the entity type.
 *
 * PRD §10's "numbers ≥ 0; formats valid" half stays in the schemas: a stored row has already
 * been through them, so re-checking shape here would only duplicate the message.
 */
export const ruleV01RequiredFields: Rule = {
  id: 'V-01',
  severity: 'error',
  appliesTo: [...entityTypes],
  check: (ctx) => {
    const config = getEntityConfig(ctx.entityType);
    const row = ctx.row as Record<string, unknown>;

    const violations: RuleViolation[] = [];
    for (const key of config.requiredOnSubmit) {
      if (!isBlank(row[key])) continue;
      const label = config.fields.find((field) => field.key === key)?.label ?? key;
      violations.push({ ruleId: 'V-01', severity: 'error', field: key, message: `${label} wajib diisi.` });
    }

    return Promise.resolve(violations.length > 0 ? violations : null);
  },
};

/** `0` and `false` are answers, not blanks; an empty string, empty list or absent value is not. */
function isBlank(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === 'string') return value.trim() === '';
  if (Array.isArray(value)) return value.length === 0;
  return false;
}
