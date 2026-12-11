import { Lock } from 'lucide-react';
import { requireCapability } from '@backend/auth/require-capability';
import { getActivePeriodQuery } from '@backend/features/period/queries/get-active-period.query';
import { listVerificationQueueQuery } from '@backend/features/verification/queries/list-verification-queue.query';
import type { VerificationQueueFilters } from '@backend/features/verification/queries/list-verification-queue.query';
import { getVerificationDetailQuery } from '@backend/features/verification/queries/get-verification-detail.query';
import type { EntityType } from '@shared/types/entity-type.type';
import type { ScreenProps } from '@shared/types/screen-props.type';
import { EmptyState } from '../../../shared/components/data/empty-state.component';
import { LockedPeriodBanner } from '../../../shared/components/layout/locked-period-banner.component';
import { PageHeader } from '../../../shared/components/layout/page-header.component';
import { NoPeriodState } from '../../../shared/components/layout/no-period-state.component';
import { VerificationQueuePanel } from '../components/verification-queue-panel.component';

const PAGE_SIZES = [25, 50, 100] as const;
const CRITERIA = [1, 2, 3, 4, 5, 6] as const;

function one(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function criterionFrom(value: string | undefined): VerificationQueueFilters['criterion'] {
  const parsed = Number(value);
  return (CRITERIA as readonly number[]).includes(parsed) ? (parsed as VerificationQueueFilters['criterion']) : undefined;
}

export async function VerificationQueueScreen({ searchParams }: ScreenProps) {
  await requireCapability('entries.verify');
  const params = await searchParams;

  const period = await getActivePeriodQuery();
  if (!period) {
    return (
      <div>
        <PageHeader title="Verifikasi" />
        <NoPeriodState />
      </div>
    );
  }

  if (period.status === 'locked') {
    return (
      <div>
        <PageHeader title="Verifikasi" />
        {period.lockedAt ? <LockedPeriodBanner tsLabel={period.ts.label} lockedAt={period.lockedAt} /> : null}
        <EmptyState icon={Lock} message="Periode terkunci." />
      </div>
    );
  }

  const page = Number(one(params.page));
  const pageSize = Number(one(params.pageSize));
  const filters: VerificationQueueFilters = {
    criterion: criterionFrom(one(params.criterion)),
    tableCode: one(params.tableCode),
    ownerDosenId: one(params.ownerDosenId),
    olderThan3Days: one(params.olderThan3Days) === 'true',
    withWarnings: one(params.withWarnings) === 'true',
    page: Number.isInteger(page) && page > 0 ? page : 1,
    pageSize: (PAGE_SIZES as readonly number[]).includes(pageSize) ? (pageSize as (typeof PAGE_SIZES)[number]) : 25,
  };

  // `?entri=<entityType>:<id>` addresses the detail panel, so it survives a refresh and is linkable.
  const [entityType, entryId] = one(params.entri)?.split(':') ?? [];

  const [{ rows, total, facets }, detail] = await Promise.all([
    listVerificationQueueQuery(filters),
    entityType && entryId ? getVerificationDetailQuery(entityType as EntityType, entryId) : Promise.resolve(null),
  ]);

  return (
    <div>
      <PageHeader title="Verifikasi" />
      <VerificationQueuePanel rows={rows} total={total} filters={filters} facets={facets} detail={detail} />
    </div>
  );
}
