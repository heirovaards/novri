'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Download, Lock, LockOpen, Plus } from 'lucide-react';
import type { ResolvedPeriod } from '@shared/types/period.type';
import type { PeriodListRow } from '@backend/features/period/queries/list-periods.query';
import type { AcademicYearOption } from '@backend/features/period/queries/list-academic-years.query';
import type { PeriodSubmissionCheck } from '@backend/features/period/queries/get-period-submission-check.query';
import { formatDateId } from '@shared/format/format-date-id';
import { formatDateTimeId } from '@shared/format/format-date-time-id';
import { Button } from '../../../shared/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../../shared/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../../shared/components/ui/table';
import { ExportDownloadLink } from '../../../shared/components/lkps/export-download-link.component';
import { StatusBadge } from '../../../shared/components/lkps/status-badge.component';
import { TsChip } from '../../../shared/components/lkps/ts-chip.component';
import { EmptyState } from '../../../shared/components/data/empty-state.component';
import { returnFocusTo } from '../../../shared/lib/return-focus-to';
import { CreatePeriodDialog } from './create-period-dialog.component';
import { ReopenPeriodDialog } from './reopen-period-dialog.component';
import { SubmitPeriodDialog } from './submit-period-dialog.component';

export type PeriodManagementPanelProps = {
  activePeriod: ResolvedPeriod | null;
  periods: PeriodListRow[];
  availableYears: AcademicYearOption[];
  submissionCheck: PeriodSubmissionCheck | null;
  canCreate: boolean;
  canSubmit: boolean;
  canReopen: boolean;
};

export function PeriodManagementPanel({
  activePeriod,
  periods,
  availableYears,
  submissionCheck,
  canCreate,
  canSubmit,
  canReopen,
}: PeriodManagementPanelProps) {
  const router = useRouter();
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [submitDialogOpen, setSubmitDialogOpen] = useState(false);
  const [reopenDialogOpen, setReopenDialogOpen] = useState(false);
  // The two dialogs' triggers, so closing one puts focus back where it came from (`returnFocusTo`).
  const submitTriggerRef = useRef<HTMLButtonElement>(null);
  const reopenTriggerRef = useRef<HTMLButtonElement>(null);

  const hasOpenPeriod = activePeriod?.status === 'open';
  const activeRow = activePeriod ? (periods.find((period) => period.id === activePeriod.id) ?? null) : null;
  const activeTsTitle = activePeriod ? `TS ${activePeriod.ts.startYear}/${activePeriod.ts.startYear + 1}` : '';
  const activeSnapshots = activeRow?.snapshots ?? [];

  return (
    <div className="flex flex-col gap-6">
      {canCreate && !hasOpenPeriod ? (
        <div className="flex justify-end">
          <Button onClick={() => setCreateDialogOpen(true)}>
            <Plus aria-hidden className="size-4" /> Buat Periode
          </Button>
        </div>
      ) : null}

      {activePeriod ? (
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0">
            <div className="flex flex-col gap-1">
              <CardTitle className="flex items-center gap-2">
                {activeTsTitle}
                <StatusBadge status={activePeriod.status} />
              </CardTitle>
              <CardDescription>Periode aktif LKPS Program Studi</CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {canSubmit && activePeriod.status === 'open' && submissionCheck ? (
                <Button ref={submitTriggerRef} onClick={() => setSubmitDialogOpen(true)}>
                  <Lock aria-hidden className="size-4" />
                  Ajukan &amp; Kunci LKPS
                </Button>
              ) : null}
              {canReopen && activePeriod.status === 'locked' ? (
                <Button ref={reopenTriggerRef} variant="outline" onClick={() => setReopenDialogOpen(true)}>
                  <LockOpen aria-hidden className="size-4" />
                  Buka Kembali Periode
                </Button>
              ) : null}
            </div>
          </CardHeader>

          <CardContent className="flex flex-col gap-3">
            <div className="flex flex-wrap gap-2">
              <TsChip year={activePeriod.ts3} />
              <TsChip year={activePeriod.ts2} />
              <TsChip year={activePeriod.ts1} />
              <TsChip year={activePeriod.ts} />
            </div>

            <div className="flex flex-col gap-1 text-sm text-muted-foreground">
              <p>
                Dibuat {formatDateId(activePeriod.createdAt)}
                {activePeriod.lockedAt
                  ? ` · Dikunci ${formatDateTimeId(activePeriod.lockedAt)}${activeRow?.lockedByName ? ` oleh ${activeRow.lockedByName}` : ''}`
                  : ''}
              </p>
              {activePeriod.status === 'open' && activeRow?.reopenedAt ? (
                <p>
                  Dibuka kembali {formatDateTimeId(activeRow.reopenedAt)}
                  {activeRow.reopenedByName ? ` oleh ${activeRow.reopenedByName}` : ''}
                  {activeRow.reopenReason ? ` — ${activeRow.reopenReason}` : ''}
                </p>
              ) : null}
            </div>
          </CardContent>
        </Card>
      ) : (
        <EmptyState icon={Plus} message="Belum ada periode LKPS. Kaprodi perlu membuat periode terlebih dahulu." />
      )}

      {activePeriod && activeSnapshots.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Daftar Snapshot</CardTitle>
            <CardDescription>Snapshot ekspor LKPS yang tersimpan bersifat tetap dan tidak dapat diubah.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto rounded-md border border-border">
              <Table>
                <TableHeader>
                  <TableRow className="bg-table-agg">
                    <TableHead className="w-24">Snapshot</TableHead>
                    <TableHead>Waktu Dibuat</TableHead>
                    <TableHead>Dibuat Oleh</TableHead>
                    <TableHead className="w-36">Tabel Lengkap</TableHead>
                    <TableHead className="w-40 text-right">Unduhan</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {activeSnapshots.map((snapshot) => (
                    <TableRow key={snapshot.id} className="h-11">
                      <TableCell className="font-mono text-[13px] font-semibold">#{snapshot.seq}</TableCell>
                      <TableCell>{formatDateTimeId(snapshot.createdAt)}</TableCell>
                      <TableCell>{snapshot.createdByName ?? '—'}</TableCell>
                      <TableCell className="tabular-nums">
                        {snapshot.completeTables} / {snapshot.totalTables}
                      </TableCell>
                      <TableCell className="text-right">
                        <ExportDownloadLink
                          href={snapshot.downloadHref}
                          ariaLabel={`Unduh Snapshot #${snapshot.seq}`}
                          className="justify-end"
                        >
                          <Download aria-hidden className="size-3.5" />
                          Unduh (.xlsx)
                        </ExportDownloadLink>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {periods.length > 0 ? (
        <div className="flex flex-col gap-2">
          <h2 className="text-[15px] font-semibold leading-[22px]">Riwayat Periode</h2>
          <div className="overflow-x-auto rounded-md border border-border">
            <Table>
              <TableHeader>
                <TableRow className="bg-table-agg">
                  <TableHead>Tahun Akademik</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Dibuat</TableHead>
                  <TableHead>Dikunci</TableHead>
                  <TableHead className="text-right">Snapshot</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {periods.map((period) => {
                  const latestSnapshot = period.snapshots[0] ?? null;
                  return (
                    <TableRow key={period.id} className="h-11">
                      <TableCell>{period.tsLabel}</TableCell>
                      <TableCell>
                        <StatusBadge status={period.status} />
                      </TableCell>
                      <TableCell>{formatDateId(period.createdAt)}</TableCell>
                      <TableCell>
                        {period.lockedAt
                          ? `${formatDateTimeId(period.lockedAt)}${period.lockedByName ? ` · ${period.lockedByName}` : ''}`
                          : '—'}
                      </TableCell>
                      <TableCell className="text-right">
                        {latestSnapshot ? (
                          <span className="inline-flex items-center justify-end gap-2">
                            <ExportDownloadLink
                              href={latestSnapshot.downloadHref}
                              ariaLabel={`Unduh Snapshot #${latestSnapshot.seq} (${period.tsLabel})`}
                            >
                              <Download aria-hidden className="size-3.5" />
                              Snapshot #{latestSnapshot.seq}
                            </ExportDownloadLink>
                            {period.snapshots.length > 1 ? (
                              <span className="text-xs text-muted-foreground tabular-nums">({period.snapshots.length} total)</span>
                            ) : null}
                          </span>
                        ) : (
                          '—'
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </div>
      ) : null}

      <CreatePeriodDialog years={availableYears} open={createDialogOpen} onOpenChange={setCreateDialogOpen} onCreated={() => router.refresh()} />

      {activePeriod && submissionCheck ? (
        <SubmitPeriodDialog tsLabel={activeTsTitle} check={submissionCheck} open={submitDialogOpen} onOpenChange={(open) => {
            setSubmitDialogOpen(open);
            if (!open) returnFocusTo(submitTriggerRef.current);
          }} />
      ) : null}

      {activePeriod && canReopen ? (
        <ReopenPeriodDialog
          key={activePeriod.id}
          periodId={activePeriod.id}
          tsLabel={activeTsTitle}
          open={reopenDialogOpen}
          onOpenChange={(open) => {
            setReopenDialogOpen(open);
            if (!open) returnFocusTo(reopenTriggerRef.current);
          }}
        />
      ) : null}
    </div>
  );
}
