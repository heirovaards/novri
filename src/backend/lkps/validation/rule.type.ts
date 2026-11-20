import type { EntityType } from '@shared/types/entity-type.type';
import type { ResolvedPeriod } from '@shared/types/period.type';
import type { ProdiSettings } from '@shared/types/prodi-settings.type';
import type { RuleViolation } from '@shared/types/action-result.type';
import type { db } from '../../db/client';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * What every rule is handed (TRD §14.1). `runEntryRules` loads `evidence` and `settings` once
 * for the whole run, so a rule never queries for them itself.
 */
export type RuleCtx<TRow = unknown> = {
  tx: Tx;
  prodiId: string;
  period: ResolvedPeriod;
  entityType: EntityType;
  row: TRow;
  evidence: Record<string, string[]>;
  settings: ProdiSettings;
};

/**
 * `check` returns `null` when the row passes. A `warning` does not block "Ajukan" but needs a
 * note from the user (FR-11.1); an `error` blocks it.
 *
 * It may return several violations where one row breaks a rule in several places at once: V-01
 * owes one message per missing field and V-02 one per empty slot (Tabel 1.B has three). TRD
 * §14.1 types this as a single violation; `runEntryRules` flattens whichever shape comes back.
 *
 * A `warning` rule must return at most one violation per entry, because `warningNotes` is keyed
 * by rule id alone — a rule that could warn several times over one row summarises them in one
 * message instead.
 */
export type Rule<TRow = unknown> = {
  id: string;
  severity: 'error' | 'warning';
  appliesTo: EntityType[];
  when?: (ctx: RuleCtx<TRow>) => boolean;
  check: (ctx: RuleCtx<TRow>) => Promise<RuleViolation | RuleViolation[] | null>;
};
