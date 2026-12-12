'use client';

import { useRouter, usePathname } from 'next/navigation';
import { ScrollText } from 'lucide-react';
import type { AuditLogFilters, AuditLogRow } from '@backend/features/audit/queries/list-audit-logs.query';
import type { AuditActorOption } from '@backend/features/audit/queries/list-audit-actors.query';
import type { EntryHistoryRow } from '@backend/features/audit/queries/get-entry-history.query';
import { auditActionLabels } from '@shared/constants/audit-action-labels';
import { formatDateTimeId } from '@shared/format/format-date-time-id';
import { DataTable } from '../../../shared/components/data/data-table.component';
import type { DataTableColumn } from '../../../shared/components/data/data-table.component';
import { EmptyState } from '../../../shared/components/data/empty-state.component';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../shared/components/ui/select';
import { Input } from '../../../shared/components/ui/input';
import { Button } from '../../../shared/components/ui/button';
import { HistoryDrawer } from '../../../shared/components/lkps/history-drawer.component';

const ALL = '__all__';

type AuditLogTableRow = Omit<AuditLogRow, 'id'> & { id: string };

export function AdminAuditLogPanel({
  rows,
  total,
  filters,
  actors,
  entityTypes,
  historyEntries,
  historyOpen,
}: {
  rows: AuditLogRow[];
  total: number;
  filters: AuditLogFilters;
  actors: AuditActorOption[];
  entityTypes: string[];
  historyEntries: EntryHistoryRow[] | null;
  historyOpen: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();

  function setParams(next: Partial<AuditLogFilters> & { riwayat?: string | null }) {
    const params = new URLSearchParams();
    const merged = { ...filters, ...next };
    for (const [key, value] of Object.entries(merged)) {
      if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
    }
    router.push(`${pathname}?${params.toString()}`);
  }

  const columns: DataTableColumn<AuditLogTableRow>[] = [
    { key: 'at', header: 'Waktu', cell: (row) => formatDateTimeId(row.at) },
    { key: 'actor', header: 'Aktor', cell: (row) => row.actorName ?? 'Sistem' },
    { key: 'action', header: 'Aksi', cell: (row) => auditActionLabels[row.action] ?? row.action },
    { key: 'entity', header: 'Objek', cell: (row) => (row.entityType ? `${row.entityType} · ${row.entityId ?? '—'}` : '—') },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Input
          type="date"
          aria-label="Dari tanggal"
          value={filters.dateFrom ?? ''}
          onChange={(event) => setParams({ dateFrom: event.target.value || undefined, page: 1 })}
          className="w-auto"
        />
        <Input
          type="date"
          aria-label="Sampai tanggal"
          value={filters.dateTo ?? ''}
          onChange={(event) => setParams({ dateTo: event.target.value || undefined, page: 1 })}
          className="w-auto"
        />
        <Select value={filters.actorUserId ?? ALL} onValueChange={(value) => setParams({ actorUserId: value === ALL ? undefined : value, page: 1 })}>
          <SelectTrigger aria-label="Filter aktor" className="w-[180px]">
            <SelectValue placeholder="Semua aktor" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Semua aktor</SelectItem>
            {actors.map((actor) => (
              <SelectItem key={actor.id} value={actor.id}>
                {actor.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={filters.action ?? ALL} onValueChange={(value) => setParams({ action: value === ALL ? undefined : value, page: 1 })}>
          <SelectTrigger aria-label="Filter aksi" className="w-[180px]">
            <SelectValue placeholder="Semua aksi" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Semua aksi</SelectItem>
            {Object.entries(auditActionLabels).map(([action, label]) => (
              <SelectItem key={action} value={action}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={filters.entityType ?? ALL} onValueChange={(value) => setParams({ entityType: value === ALL ? undefined : value, page: 1 })}>
          <SelectTrigger aria-label="Filter jenis entitas" className="w-[180px]">
            <SelectValue placeholder="Semua jenis entitas" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Semua jenis entitas</SelectItem>
            {entityTypes.map((type) => (
              <SelectItem key={type} value={type}>
                {type}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {filters.dateFrom || filters.dateTo || filters.actorUserId || filters.action || filters.entityType ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setParams({ dateFrom: undefined, dateTo: undefined, actorUserId: undefined, action: undefined, entityType: undefined, page: 1 })}
          >
            Reset
          </Button>
        ) : null}
      </div>
      {rows.length === 0 ? (
        <EmptyState icon={ScrollText} message="Belum ada catatan audit yang cocok dengan filter." />
      ) : (
        <DataTable
          columns={columns}
          rows={rows.map((row) => ({ ...row, id: String(row.id) }))}
          total={total}
          page={filters.page}
          pageSize={filters.pageSize}
          onPageChange={(page) => setParams({ page })}
          onPageSizeChange={(pageSize) => setParams({ pageSize, page: 1 })}
          onRowClick={(row) => row.entityType && row.entityId && setParams({ riwayat: `${row.entityType}:${row.entityId}` })}
        />
      )}
      <HistoryDrawer open={historyOpen} onOpenChange={(open) => !open && setParams({ riwayat: null })} entries={historyEntries ?? []} />
    </div>
  );
}
