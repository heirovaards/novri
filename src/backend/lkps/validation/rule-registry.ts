import { ruleV01RequiredFields } from './rules/v01-required-fields.rule';
import { ruleV02EvidenceRequired } from './rules/v02-evidence-required.rule';
import { ruleV03YearInPeriodRange } from './rules/v03-year-in-period-range.rule';
import { ruleV05EwmpTotalPositive } from './rules/v05-ewmp-total-positive.rule';
import { ruleV06EwmpSksRange } from './rules/v06-ewmp-sks-range.rule';
import { ruleV07EwmpManajemenDefault } from './rules/v07-ewmp-manajemen-default.rule';
import { ruleV08SpmiAuditorCount } from './rules/v08-spmi-auditor-count.rule';
import { ruleV22UniqueWithinTable } from './rules/v22-unique-within-table.rule';
import { ruleV24UppsProgramDates } from './rules/v24-upps-program-dates.rule';
import type { Rule } from './rule.type';

/**
 * Every rule `runEntryRules` runs, in rule-id order, which is also the order violations are
 * reported in. The cross-cutting four are phase 06's; V-09 … V-24 (minus V-21) join as the
 * phases that own their tables build them.
 *
 * V-04 and V-21 are deliberately absent: TRD §14.3 marks both as called directly by the master
 * actions and the upload handler, which validate input rather than a stored entry.
 */
export const ruleRegistry: Rule[] = [
  ruleV01RequiredFields,
  ruleV02EvidenceRequired,
  ruleV03YearInPeriodRange,
  ruleV05EwmpTotalPositive,
  ruleV06EwmpSksRange,
  ruleV07EwmpManajemenDefault,
  ruleV08SpmiAuditorCount,
  ruleV22UniqueWithinTable,
  ruleV24UppsProgramDates,
];
