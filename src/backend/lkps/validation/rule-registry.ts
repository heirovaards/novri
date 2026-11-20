import { ruleV01RequiredFields } from './rules/v01-required-fields.rule';
import { ruleV02EvidenceRequired } from './rules/v02-evidence-required.rule';
import { ruleV03YearInPeriodRange } from './rules/v03-year-in-period-range.rule';
import { ruleV22UniqueWithinTable } from './rules/v22-unique-within-table.rule';
import { ruleV24UppsProgramDates } from './rules/v24-upps-program-dates.rule';
import type { Rule } from './rule.type';

/**
 * Every rule `runEntryRules` runs, in rule-id order, which is also the order violations are
 * reported in. The cross-cutting four are this phase's; V-05 … V-24 join as the phases that own
 * their tables build them.
 *
 * V-04 and V-21 are deliberately absent: TRD §14.3 marks both as called directly by the master
 * actions and the upload handler, which validate input rather than a stored entry.
 */
export const ruleRegistry: Rule[] = [ruleV01RequiredFields, ruleV02EvidenceRequired, ruleV03YearInPeriodRange, ruleV22UniqueWithinTable, ruleV24UppsProgramDates];
