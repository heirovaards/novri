import { isNotNull } from 'drizzle-orm';
import { requireCapability } from '../../../auth/require-capability';
import { auditLogTable } from '../../../db/tables/audit-log.table';
import { db } from '../../../db/client';

export async function listAuditEntityTypesQuery(): Promise<string[]> {
  await requireCapability('audit.view');

  const rows = await db.selectDistinct({ entityType: auditLogTable.entityType }).from(auditLogTable).where(isNotNull(auditLogTable.entityType));
  return rows.map((row) => row.entityType!).sort();
}
