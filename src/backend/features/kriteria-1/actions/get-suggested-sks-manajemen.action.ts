'use server';

import { z } from 'zod';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { runAction } from '../../../shared/run-action';
import { getSuggestedSksManajemenQuery } from '../queries/get-suggested-sks-manajemen.query';

const dosenIdSchema = z.uuid();

/**
 * A thin client-callable wrapper around `getSuggestedSksManajemenQuery` (PRD §8.8). `EwmpForm`
 * needs this the moment a Dosen is picked (Kaprodi/Admin Prodi) or on mount for a DTPR fixed to
 * themselves — and `check:conventions`' import-boundary rule only lets a non-screen component
 * reach a backend query through an action (or through a `search-*-options` query, which this is
 * not). `get-dosen-prefill.action.ts` exists for Tabel 1.A.1 for the same reason.
 *
 * Calls `requireActorCapability` directly so unauthenticated/forbidden callers receive a coded
 * `DomainError` from `runAction` instead of triggering `redirect()` inside the query.
 */
export async function getSuggestedSksManajemenAction(dosenId: unknown): Promise<ActionResult<number | null>> {
  return runAction(async () => {
    await requireActorCapability('entries.manage_all');
    const id = dosenIdSchema.parse(dosenId);
    return getSuggestedSksManajemenQuery(id);
  });
}
