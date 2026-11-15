import type { ResolvedYear } from '@shared/types/period.type';

export function TsChip({ year }: { year: Pick<ResolvedYear, 'label' | 'startYear'> }) {
  return (
    <span className="inline-flex items-center rounded-full border border-border px-2 py-0.5 font-mono text-xs text-muted-foreground">
      {year.label} · {year.startYear}/{year.startYear + 1}
    </span>
  );
}
