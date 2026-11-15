import { and, desc, eq, gte, lte, sql } from 'drizzle-orm';
import { requireCapability } from '../../../auth/require-capability';
import { auditLogTable } from '../../../db/tables/audit-log.table';
import { user } from '../../../db/auth-schema';
import { db } from '../../../db/client';

export type AuditLogFilters = {
  dateFrom?: string;
  dateTo?: string;
  actorUserId?: string;
  action?: string;
  entityType?: string;
  page: number;
  pageSize: 25 | 50 | 100;
};

export type AuditLogRow = {
  id: number;
  at: Date;
  actorUserId: string | null;
  actorName: string | null;
  action: string;
  entityType: string | null;
  entityId: string | null;
};

export async function listAuditLogsQuery(filters: AuditLogFilters): Promise<{ rows: AuditLogRow[]; total: number }> {
  await requireCapability('audit.view');

  const conditions = [
    filters.dateFrom ? gte(auditLogTable.at, new Date(filters.dateFrom)) : undefined,
    filters.dateTo ? lte(auditLogTable.at, new Date(`${filters.dateTo}T23:59:59.999Z`)) : undefined,
    filters.actorUserId ? eq(auditLogTable.actorUserId, filters.actorUserId) : undefined,
    filters.action ? eq(auditLogTable.action, filters.action as (typeof auditLogTable.action.enumValues)[number]) : undefined,
    filters.entityType ? eq(auditLogTable.entityType, filters.entityType) : undefined,
  ].filter((condition) => condition !== undefined);
  const where = conditions.length > 0 ? and(...conditions) : undefined;

  const [rows, countRows] = await Promise.all([
    db
      .select({
        id: auditLogTable.id,
        at: auditLogTable.at,
        actorUserId: auditLogTable.actorUserId,
        actorName: user.name,
        action: auditLogTable.action,
        entityType: auditLogTable.entityType,
        entityId: auditLogTable.entityId,
      })
      .from(auditLogTable)
      .leftJoin(user, eq(user.id, auditLogTable.actorUserId))
      .where(where)
      .orderBy(desc(auditLogTable.at))
      .limit(filters.pageSize)
      .offset((filters.page - 1) * filters.pageSize),
    db.select({ count: sql<number>`count(*)` }).from(auditLogTable).where(where),
  ]);

  return { rows, total: Number(countRows[0]?.count ?? 0) };
}
