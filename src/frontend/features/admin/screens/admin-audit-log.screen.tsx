import { requireCapability } from '@backend/auth/require-capability';
import { listAuditLogsQuery } from '@backend/features/audit/queries/list-audit-logs.query';
import { listAuditActorsQuery } from '@backend/features/audit/queries/list-audit-actors.query';
import { listAuditEntityTypesQuery } from '@backend/features/audit/queries/list-audit-entity-types.query';
import { getEntryHistoryQuery } from '@backend/features/audit/queries/get-entry-history.query';
import type { ScreenProps } from '@shared/types/screen-props.type';
import { PageHeader } from '../../../shared/components/layout/page-header.component';
import { AdminAuditLogPanel } from '../components/admin-audit-log-panel.component';

const PAGE_SIZES = [25, 50, 100] as const;

function one(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export async function AdminAuditLogScreen({ searchParams }: ScreenProps) {
  await requireCapability('audit.view');
  const params = await searchParams;

  const page = Number(one(params.page));
  const pageSize = Number(one(params.pageSize));
  const filters = {
    dateFrom: one(params.dateFrom),
    dateTo: one(params.dateTo),
    actorUserId: one(params.actorUserId),
    action: one(params.action),
    entityType: one(params.entityType),
    page: Number.isInteger(page) && page > 0 ? page : 1,
    pageSize: (PAGE_SIZES as readonly number[]).includes(pageSize) ? (pageSize as (typeof PAGE_SIZES)[number]) : 25,
  };

  const riwayat = one(params.riwayat);
  const [entityType, entityId] = riwayat?.split(':') ?? [];

  const [{ rows, total }, actors, entityTypes, historyEntries] = await Promise.all([
    listAuditLogsQuery(filters),
    listAuditActorsQuery(),
    listAuditEntityTypesQuery(),
    entityType && entityId ? getEntryHistoryQuery(entityType, entityId) : Promise.resolve(null),
  ]);

  return (
    <div>
      <PageHeader title="Audit" />
      <AdminAuditLogPanel
        rows={rows}
        total={total}
        filters={filters}
        actors={actors}
        entityTypes={entityTypes}
        historyEntries={historyEntries}
        historyOpen={historyEntries !== null}
      />
    </div>
  );
}
