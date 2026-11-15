'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus } from 'lucide-react';
import type { ResolvedPeriod } from '@shared/types/period.type';
import type { PeriodListRow } from '@backend/features/period/queries/list-periods.query';
import type { AcademicYearOption } from '@backend/features/period/queries/list-academic-years.query';
import { formatDateId } from '@shared/format/format-date-id';
import { Button } from '../../../shared/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../../shared/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../../shared/components/ui/table';
import { StatusBadge } from '../../../shared/components/lkps/status-badge.component';
import { TsChip } from '../../../shared/components/lkps/ts-chip.component';
import { EmptyState } from '../../../shared/components/data/empty-state.component';
import { CreatePeriodDialog } from './create-period-dialog.component';

export function PeriodManagementPanel({
  activePeriod,
  periods,
  availableYears,
  canCreate,
}: {
  activePeriod: ResolvedPeriod | null;
  periods: PeriodListRow[];
  availableYears: AcademicYearOption[];
  canCreate: boolean;
}) {
  const router = useRouter();
  const [dialogOpen, setDialogOpen] = useState(false);
  const hasOpenPeriod = activePeriod?.status === 'open';

  return (
    <div className="flex flex-col gap-4">
      {canCreate && !hasOpenPeriod ? (
        <div className="flex justify-end">
          <Button onClick={() => setDialogOpen(true)}>
            <Plus className="size-4" /> Buat Periode
          </Button>
        </div>
      ) : null}

      {activePeriod ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              TS {activePeriod.ts.startYear}/{activePeriod.ts.startYear + 1}
              <StatusBadge status={activePeriod.status} />
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <div className="flex flex-wrap gap-2">
              <TsChip year={activePeriod.ts3} />
              <TsChip year={activePeriod.ts2} />
              <TsChip year={activePeriod.ts1} />
              <TsChip year={activePeriod.ts} />
            </div>
            <p className="text-sm text-muted-foreground">
              Dibuat {formatDateId(activePeriod.createdAt)}
              {activePeriod.lockedAt ? ` · Dikunci ${formatDateId(activePeriod.lockedAt)}` : ''}
            </p>
          </CardContent>
        </Card>
      ) : (
        <EmptyState icon={Plus} message="Belum ada periode LKPS. Kaprodi perlu membuat periode terlebih dahulu." />
      )}

      {periods.length > 0 ? (
        <div className="overflow-x-auto rounded-md border border-border">
          <Table>
            <TableHeader>
              <TableRow className="bg-table-agg">
                <TableHead>Tahun Akademik</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Dibuat</TableHead>
                <TableHead>Dikunci</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {periods.map((period) => (
                <TableRow key={period.id} className="h-11">
                  <TableCell>{period.tsLabel}</TableCell>
                  <TableCell>
                    <StatusBadge status={period.status} />
                  </TableCell>
                  <TableCell>{formatDateId(period.createdAt)}</TableCell>
                  <TableCell>{period.lockedAt ? formatDateId(period.lockedAt) : '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : null}

      <CreatePeriodDialog years={availableYears} open={dialogOpen} onOpenChange={setDialogOpen} onCreated={() => router.refresh()} />
    </div>
  );
}
