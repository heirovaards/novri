import { eq, isNotNull } from 'drizzle-orm';
import { requireCapability } from '../../../auth/require-capability';
import { auditLogTable } from '../../../db/tables/audit-log.table';
import { user } from '../../../db/auth-schema';
import { db } from '../../../db/client';

export type AuditActorOption = { id: string; name: string };

export async function listAuditActorsQuery(): Promise<AuditActorOption[]> {
  await requireCapability('audit.view');

  const rows = await db
    .selectDistinct({ id: user.id, name: user.name })
    .from(auditLogTable)
    .innerJoin(user, eq(user.id, auditLogTable.actorUserId))
    .where(isNotNull(auditLogTable.actorUserId));

  return rows;
}
