'use client';

import { useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { CheckSquare } from 'lucide-react';
import { toast } from 'sonner';
import type { VerificationQueueFacets, VerificationQueueFilters, VerificationQueueRow } from '@backend/features/verification/queries/list-verification-queue.query';
import type { VerificationDetail } from '@backend/features/verification/queries/get-verification-detail.query';
import { verifyEntriesAction } from '@backend/features/verification/actions/verify-entries.action';
import { returnEntryAction } from '@backend/features/verification/actions/return-entry.action';
import { formatDateTimeId } from '@shared/format/format-date-time-id';
import { formatNumberId } from '@shared/format/format-number-id';
import { DataTable } from '../../../shared/components/data/data-table.component';
import type { DataTableColumn } from '../../../shared/components/data/data-table.component';
import { FilterBar } from '../../../shared/components/data/filter-bar.component';
import { EmptyState } from '../../../shared/components/data/empty-state.component';
import { Checkbox } from '../../../shared/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../shared/components/ui/select';
import { ReturnDialog } from '../../../shared/components/overlay/return-dialog.component';
import { BulkVerifyBar } from './bulk-verify-bar.component';
import { VerificationDetailPanel } from './verification-detail-panel.component';

const ALL = '__all__';
const CRITERIA = [1, 2, 3, 4, 5, 6] as const;

/** Ids are unique per entity table, not across them, so selection is keyed by both. */
function rowKey(row: { entityType: string; id: string }): string {
  return `${row.entityType}:${row.id}`;
}

function submittedLabel(ageDays: number): string {
  if (ageDays <= 0) return 'Hari ini';
  return `${formatNumberId(ageDays)} hari lalu`;
}

export function VerificationQueuePanel({
  rows,
  total,
  filters,
  facets,
  detail,
}: {
  rows: VerificationQueueRow[];
  total: number;
  filters: VerificationQueueFilters;
  /** Describes the queue without the Tabel and Pemilik filters, so neither select collapses to its own value. */
  facets: VerificationQueueFacets;
  detail: VerificationDetail | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [isPending, setIsPending] = useState(false);
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [isReturning, setIsReturning] = useState(false);

  function setParams(next: Partial<VerificationQueueFilters> & { entri?: string | null }) {
    const params = new URLSearchParams();
    const merged = { ...filters, entri: detail ? rowKey(detail) : undefined, ...next };
    for (const [key, value] of Object.entries(merged)) {
      if (value !== undefined && value !== null && value !== '' && value !== false) params.set(key, String(value));
    }
    router.push(`${pathname}?${params.toString()}`);
  }

  function toggleRow(row: VerificationQueueRow) {
    const key = rowKey(row);
    setBulkError(null);
    setSelectedKeys((current) => (current.includes(key) ? current.filter((entry) => entry !== key) : [...current, key]));
  }

  async function verifyEntries(entries: { entityType: string; id: string; rowVersion: number }[], onConflict: (message: string) => void) {
    setIsPending(true);
    setBulkError(null);
    setDetailError(null);
    try {
      const result = await verifyEntriesAction({ entries });
      if (result.ok) {
        toast.success(`${formatNumberId(result.data.verifiedCount)} entri terverifikasi.`);
        setSelectedKeys([]);
        // A row someone else verified in the meantime simply leaves the queue on this refresh.
        router.refresh();
        return true;
      }
      onConflict(result.message);
      toast.error(result.message);
      return false;
    } finally {
      setIsPending(false);
    }
  }

  async function handleReturn(note: string) {
    if (!detail) return;
    setIsPending(true);
    setDetailError(null);
    try {
      const result = await returnEntryAction({ entityType: detail.entityType, id: detail.id, rowVersion: detail.rowVersion, note });
      if (result.ok) {
        toast.success('Entri dikembalikan ke pemilik.');
        setIsReturning(false);
        setParams({ entri: null });
        router.refresh();
        return;
      }
      setDetailError(result.message);
      toast.error(result.message);
    } finally {
      setIsPending(false);
    }
  }

  const columns: DataTableColumn<VerificationQueueRow>[] = [
    {
      key: 'pilih',
      header: 'Pilih',
      cell: (row) => (
        // The row itself opens the detail panel; ticking it must not.
        <span onClick={(event) => event.stopPropagation()} className="flex">
          <Checkbox checked={selectedKeys.includes(rowKey(row))} onCheckedChange={() => toggleRow(row)} aria-label={`Pilih ${row.summary}`} />
        </span>
      ),
    },
    {
      key: 'tabel',
      header: 'Tabel',
      cell: (row) =>
        row.tableCodes.length === 0 ? (
          '—'
        ) : (
          <span className="flex flex-wrap gap-1">
            {row.tableCodes.map((code) => (
              <span key={code} className="rounded-full border border-border px-2 py-0.5 font-mono text-xs">
                {code}
              </span>
            ))}
          </span>
        ),
    },
    { key: 'entri', header: 'Entri', cell: (row) => <span className="line-clamp-2">{row.summary}</span> },
    { key: 'pemilik', header: 'Pemilik', cell: (row) => row.ownerName },
    { key: 'diajukan', header: 'Diajukan', cell: (row) => <span title={formatDateTimeId(row.submittedAt)}>{submittedLabel(row.ageDays)}</span> },
    {
      key: 'peringatan',
      header: 'Peringatan',
      align: 'right',
      cell: (row) =>
        row.warningCount === 0 ? (
          '—'
        ) : (
          <span className="inline-flex items-center rounded-full bg-warning-soft px-2 py-0.5 text-xs font-semibold text-warning-soft-fg">
            {formatNumberId(row.warningCount)}
          </span>
        ),
    },
  ];

  const selectedRows = rows.filter((row) => selectedKeys.includes(rowKey(row)));
  const hasActiveFilters = Boolean(filters.criterion || filters.tableCode || filters.ownerDosenId || filters.olderThan3Days || filters.withWarnings);

  return (
    <div className="flex flex-col gap-4 lg:flex-row">
      <div className="flex min-w-0 flex-1 flex-col gap-4 rounded-md border border-border bg-card p-4">
        <FilterBar
          hasActiveFilters={hasActiveFilters}
          onReset={() => router.push(pathname)}
        >
          <Select
            value={filters.criterion ? String(filters.criterion) : ALL}
            onValueChange={(value) => setParams({ criterion: value === ALL ? undefined : (Number(value) as VerificationQueueFilters['criterion']), page: 1 })}
          >
            <SelectTrigger className="w-[160px]" aria-label="Kriteria">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Semua kriteria</SelectItem>
              {CRITERIA.map((criterion) => (
                <SelectItem key={criterion} value={String(criterion)}>
                  Kriteria {criterion}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={filters.tableCode ?? ALL} onValueChange={(value) => setParams({ tableCode: value === ALL ? undefined : value, page: 1 })}>
            <SelectTrigger className="w-[220px]" aria-label="Tabel">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Semua tabel</SelectItem>
              {facets.tables.map((table) => (
                <SelectItem key={table.code} value={table.code}>
                  {table.code} · {table.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={filters.ownerDosenId ?? ALL} onValueChange={(value) => setParams({ ownerDosenId: value === ALL ? undefined : value, page: 1 })}>
            <SelectTrigger className="w-[180px]" aria-label="Pemilik">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Semua pemilik</SelectItem>
              {facets.owners.map((owner) => (
                <SelectItem key={owner.id} value={owner.id}>
                  {owner.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={filters.olderThan3Days ?? false} onCheckedChange={(checked) => setParams({ olderThan3Days: checked === true || undefined, page: 1 })} />
            Lebih dari 3 hari
          </label>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={filters.withWarnings ?? false} onCheckedChange={(checked) => setParams({ withWarnings: checked === true || undefined, page: 1 })} />
            Ada peringatan
          </label>
        </FilterBar>

        <BulkVerifyBar
          selectedCount={selectedRows.length}
          isPending={isPending}
          errorMessage={bulkError}
          onVerifyAll={() =>
            verifyEntries(
              selectedRows.map((row) => ({ entityType: row.entityType, id: row.id, rowVersion: row.rowVersion })),
              setBulkError,
            )
          }
          onClear={() => {
            setSelectedKeys([]);
            setBulkError(null);
          }}
        />

        {rows.length === 0 ? (
          <EmptyState icon={CheckSquare} message="Tidak ada entri yang menunggu verifikasi." />
        ) : (
          <DataTable
            columns={columns}
            rows={rows}
            total={total}
            page={filters.page}
            pageSize={filters.pageSize}
            onPageChange={(page) => setParams({ page })}
            onPageSizeChange={(pageSize) => setParams({ pageSize, page: 1 })}
            onRowClick={(row) => setParams({ entri: rowKey(row) })}
          />
        )}
      </div>

      {detail ? (
        <VerificationDetailPanel
          detail={detail}
          isPending={isPending}
          errorMessage={detailError}
          onVerify={async () => {
            const verified = await verifyEntries([{ entityType: detail.entityType, id: detail.id, rowVersion: detail.rowVersion }], setDetailError);
            if (verified) setParams({ entri: null });
          }}
          onReturn={() => setIsReturning(true)}
        />
      ) : null}

      <ReturnDialog open={isReturning} onOpenChange={setIsReturning} entrySummary={detail?.summary} isSubmitting={isPending} onConfirm={handleReturn} />
    </div>
  );
}
