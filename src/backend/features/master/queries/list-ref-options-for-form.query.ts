import { and, eq, inArray, or } from 'drizzle-orm';
import type { RefOptionType } from '@shared/constants/ref-option-type-labels';
import { refOptionTable } from '../../../db/tables/ref-option.table';
import { db } from '../../../db/client';

export type RefOptionPickerItem = { id: string; label: string; active: boolean };

export async function listRefOptionsForFormQuery(type: RefOptionType, includeIds: string[] = []): Promise<RefOptionPickerItem[]> {
  const rows = await db
    .select({ id: refOptionTable.id, label: refOptionTable.label, active: refOptionTable.active, sort: refOptionTable.sort })
    .from(refOptionTable)
    .where(and(eq(refOptionTable.type, type), or(eq(refOptionTable.active, true), includeIds.length > 0 ? inArray(refOptionTable.id, includeIds) : undefined)))
    .orderBy(refOptionTable.sort);

  return rows.map((row) => ({ id: row.id, label: row.label, active: row.active }));
}
