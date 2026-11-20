import { and, eq } from 'drizzle-orm';
import type { RuleViolation } from '@shared/types/action-result.type';
import type { EwmpSksRange, ProdiSettings } from '@shared/types/prodi-settings.type';
import { evidenceLinkTable } from '../../db/tables/evidence-link.table';
import { loadProdiSetting } from '../../features/settings/lib/load-prodi-setting';
import { ruleRegistry } from './rule-registry';
import type { RuleCtx } from './rule.type';

/**
 * `evidence` and `settings` are optional here and only here: every rule receives them filled
 * (`RuleCtx`). `runTableRules` loads a whole table's evidence in one query and passes it in;
 * a single-entry caller leaves both out and this loads them.
 */
type RunEntryRulesInput = Omit<RuleCtx, 'evidence' | 'settings'> & Partial<Pick<RuleCtx, 'evidence' | 'settings'>>;

/** The default of PRD §10 V-06's `[CONFIRM A-02]` range, also in `get-validation-settings.query.ts`. */
const defaultEwmpSksRange: EwmpSksRange = { min: 12, max: 16 };

export async function runEntryRules(input: RunEntryRulesInput): Promise<RuleViolation[]> {
  const ctx: RuleCtx = {
    ...input,
    evidence: input.evidence ?? (await loadEvidence(input)),
    settings: input.settings ?? (await loadSettings(input)),
  };

  const violations: RuleViolation[] = [];
  for (const rule of ruleRegistry) {
    if (!rule.appliesTo.includes(ctx.entityType)) continue;
    if (rule.when && !rule.when(ctx)) continue;

    // Sequential, not Promise.all: the rules share one transaction, whose single connection
    // cannot serve concurrent queries, and the violation order follows the registry's.
    const found = await rule.check(ctx);
    if (found === null) continue;
    violations.push(...(Array.isArray(found) ? found : [found]));
  }
  return violations;
}

async function loadEvidence(input: RunEntryRulesInput): Promise<Record<string, string[]>> {
  // Every entry row carries `id`; a row not yet inserted has no evidence links to find.
  const entryId = (input.row as { id?: string } | null)?.id;
  if (!entryId) return {};

  const links = await input.tx
    .select({ slot: evidenceLinkTable.slot, fileId: evidenceLinkTable.fileId })
    .from(evidenceLinkTable)
    .where(and(eq(evidenceLinkTable.entityType, input.entityType), eq(evidenceLinkTable.entityId, entryId)));

  const bySlot: Record<string, string[]> = {};
  for (const link of links) (bySlot[link.slot] ??= []).push(link.fileId);
  return bySlot;
}

async function loadSettings(input: RunEntryRulesInput): Promise<ProdiSettings> {
  // `loadProdiSetting` reads off the pool rather than the caller's transaction, which is right
  // here: nothing writes settings inside a rule run, and sharing the one reader keeps the
  // `ewmp_sks_range` key named in a single place.
  const range = await loadProdiSetting<EwmpSksRange>(input.prodiId, 'ewmp_sks_range');
  return { ewmpSksRange: range ?? defaultEwmpSksRange };
}
