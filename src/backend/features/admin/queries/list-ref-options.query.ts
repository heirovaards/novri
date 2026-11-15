import { asc, eq } from 'drizzle-orm';
import type { RefOptionType } from '@shared/constants/ref-option-type-labels';
import { requireCapability } from '../../../auth/require-capability';
import { refOptionTable } from '../../../db/tables/ref-option.table';
import { db } from '../../../db/client';

export type RefOptionRow = { id: string; type: RefOptionType; label: string; sort: number; active: boolean; defaultSks: number | null };

export async function listRefOptionsQuery(type: RefOptionType): Promise<RefOptionRow[]> {
  await requireCapability('refs.manage');

  const rows = await db.select().from(refOptionTable).where(eq(refOptionTable.type, type)).orderBy(asc(refOptionTable.sort));

  return rows.map((row) => ({
    id: row.id,
    type: row.type as RefOptionType,
    label: row.label,
    sort: row.sort,
    active: row.active,
    defaultSks: (row.meta as { defaultSks?: number } | null)?.defaultSks ?? null,
  }));
}
