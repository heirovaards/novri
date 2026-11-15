import { and, eq } from 'drizzle-orm';
import { prodiSettingTable } from '../../../db/tables/prodi-setting.table';
import { db } from '../../../db/client';

export async function loadProdiSetting<T>(prodiId: string, key: string): Promise<T | null> {
  const [row] = await db
    .select({ value: prodiSettingTable.value })
    .from(prodiSettingTable)
    .where(and(eq(prodiSettingTable.prodiId, prodiId), eq(prodiSettingTable.key, key)))
    .limit(1);
  return (row?.value as T | undefined) ?? null;
}
