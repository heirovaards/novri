import type { ResolvedPeriod } from '@shared/types/period.type';
import { StatusBadge } from '../lkps/status-badge.component';

export function PeriodSwitcher({ activePeriod }: { activePeriod: ResolvedPeriod | null }) {
  if (!activePeriod) {
    return <span className="rounded-md bg-muted px-2.5 py-1 text-sm text-muted-foreground">Belum ada periode</span>;
  }

  return (
    <span className="flex items-center gap-2 rounded-md bg-muted px-2.5 py-1 text-sm text-foreground">
      TS {activePeriod.ts.startYear}/{activePeriod.ts.startYear + 1}
      <StatusBadge status={activePeriod.status} />
    </span>
  );
}
