'use server';

import { and, eq, ne } from 'drizzle-orm';
import { refOptionSchema } from '@shared/schemas/admin/ref-option.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { runAction } from '../../../shared/run-action';
import { DomainError } from '../../../shared/domain-error';
import { withActor } from '../../../shared/with-actor';
import { refOptionTable } from '../../../db/tables/ref-option.table';

export async function updateRefOptionAction(input: unknown): Promise<ActionResult<void>> {
  return runAction(async () => {
    const actor = await requireActorCapability('refs.manage');
    const data = refOptionSchema.parse(input);
    if (!data.id) throw new DomainError('INVALID_INPUT', 'ID opsi wajib diisi.');
    const id = data.id;

    await withActor(actor.id, async (tx) => {
      const [existing] = await tx
        .select({ id: refOptionTable.id })
        .from(refOptionTable)
        .where(and(eq(refOptionTable.type, data.type), eq(refOptionTable.label, data.label), ne(refOptionTable.id, id)))
        .limit(1);
      if (existing) throw new DomainError('CONFLICT', 'Opsi dengan label ini sudah ada.');

      await tx
        .update(refOptionTable)
        .set({ label: data.label, meta: data.defaultSks !== undefined ? { defaultSks: data.defaultSks } : null })
        .where(eq(refOptionTable.id, id));
    });
  });
}
