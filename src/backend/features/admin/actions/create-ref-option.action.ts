'use server';

import { and, eq, sql } from 'drizzle-orm';
import { refOptionSchema } from '@shared/schemas/admin/ref-option.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { runAction } from '../../../shared/run-action';
import { DomainError } from '../../../shared/domain-error';
import { withActor } from '../../../shared/with-actor';
import { refOptionTable } from '../../../db/tables/ref-option.table';

export async function createRefOptionAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const actor = await requireActorCapability('refs.manage');
    const data = refOptionSchema.parse(input);

    const id = await withActor(actor.id, async (tx) => {
      const [existing] = await tx
        .select({ id: refOptionTable.id })
        .from(refOptionTable)
        .where(and(eq(refOptionTable.type, data.type), eq(refOptionTable.label, data.label)))
        .limit(1);
      if (existing) throw new DomainError('CONFLICT', 'Opsi dengan label ini sudah ada.');

      const [row] = await tx
        .select({ maxSort: sql<number>`coalesce(max(${refOptionTable.sort}), -1)` })
        .from(refOptionTable)
        .where(eq(refOptionTable.type, data.type));
      const maxSort = row?.maxSort ?? -1;

      const [created] = await tx
        .insert(refOptionTable)
        .values({
          type: data.type,
          label: data.label,
          sort: maxSort + 1,
          meta: data.defaultSks !== undefined ? { defaultSks: data.defaultSks } : null,
        })
        .returning({ id: refOptionTable.id });
      return created!.id;
    });

    return { id };
  });
}
