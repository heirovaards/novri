import { and, desc, eq, or } from 'drizzle-orm';
import { auditLogTable } from '../../../db/tables/audit-log.table';
import { user } from '../../../db/auth-schema';
import { db } from '../../../db/client';

export type EntryHistoryRow = {
  id: number;
  at: Date;
  actorUserId: string | null;
  actorName: string | null;
  action: string;
  before: unknown;
  after: unknown;
};

export async function getEntryHistoryQuery(entityType: string, id: string): Promise<EntryHistoryRow[]> {
  return db
    .select({
      id: auditLogTable.id,
      at: auditLogTable.at,
      actorUserId: auditLogTable.actorUserId,
      actorName: user.name,
      action: auditLogTable.action,
      before: auditLogTable.before,
      after: auditLogTable.after,
    })
    .from(auditLogTable)
    .leftJoin(user, eq(user.id, auditLogTable.actorUserId))
    .where(and(eq(auditLogTable.entityType, entityType), or(eq(auditLogTable.entityId, id), eq(auditLogTable.parentEntityId, id))))
    .orderBy(desc(auditLogTable.at));
}
