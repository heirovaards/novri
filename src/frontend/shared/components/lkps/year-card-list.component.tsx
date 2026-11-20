'use client';

import { cn } from 'cn';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { ResolvedYear } from '@shared/types/period.type';
import { StatusBadge } from './status-badge.component';
import { TsChip } from './ts-chip.component';

export type YearCard = {
  year: ResolvedYear;
  /** Absent when no record exists for the year yet. */
  status?: EntryStatus;
  /** Two or three key numbers per DESIGN §8; already formatted by the caller. */
  metrics?: { label: string; value: string }[];
};

export function YearCardList({
  cards,
  selectedYearId,
  onSelect,
}: {
  cards: YearCard[];
  selectedYearId: string | undefined;
  onSelect: (academicYearId: string) => void;
}) {
  return (
    <ul className="flex flex-col gap-2">
      {cards.map((card) => {
        const isSelected = card.year.id === selectedYearId;

        return (
          <li key={card.year.id}>
            <button
              type="button"
              aria-current={isSelected ? 'true' : undefined}
              onClick={() => onSelect(card.year.id)}
              className={cn(
                'flex w-full flex-col gap-2 rounded-md border px-3 py-2.5 text-left transition-colors',
                isSelected ? 'border-[1.5px] border-brand-500 bg-brand-50' : 'border-border hover:bg-brand-50',
              )}
            >
              <span className="flex items-center justify-between gap-2">
                <TsChip year={card.year} />
                {card.status ? <StatusBadge status={card.status} /> : null}
              </span>
              {card.metrics && card.metrics.length > 0 ? (
                <span className="flex flex-col gap-0.5">
                  {card.metrics.map((metric) => (
                    <span key={metric.label} className="flex items-center justify-between gap-3 text-[13px] leading-[19px]">
                      <span className="text-muted-foreground">{metric.label}</span>
                      <span className="font-medium tabular-nums">{metric.value}</span>
                    </span>
                  ))}
                </span>
              ) : (
                <span className="text-[13px] leading-[19px] text-muted-foreground">Belum diisi</span>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
