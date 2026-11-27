'use server';

import type { ActionResult } from '@shared/types/action-result.type';
import { submitEntryAction } from '../../verification/actions/submit-entry.action';
import type { SubmitEntryResult } from '../../verification/actions/submit-entry.action';

/**
 * "Ajukan Pemetaan" (PRD §8.16, DESIGN §7.7), called identically from all three of 2.B.1/2.B.2/
 * 2.B.3's `KurikulumPemetaanBar`. A thin, entity-fixed wrapper around the generic
 * `submitEntryAction` (TRD §13.4) — the period gate, V-23, `transitionEntryStatus`'s `submit`
 * transition and D-12's Kaprodi collapse are already exactly right there, so this file exists
 * only so the three screens call a named, entity-specific action instead of passing an
 * `entityType` themselves. Validation and error shaping stay entirely `submitEntryAction`'s.
 */
export async function submitKurikulumPemetaanAction(input: unknown): Promise<ActionResult<SubmitEntryResult>> {
  const base = input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
  return submitEntryAction({ ...base, entityType: 'kurikulum_pemetaan' });
}
