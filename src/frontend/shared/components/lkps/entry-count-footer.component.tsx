import { entryStatusLabels } from '@shared/constants/entry-status-labels';
import { formatNumberId } from '@shared/format/format-number-id';
import type { EntryStatus } from '@shared/types/entry-status.type';

/** DESIGN §7.3 reads "5 entri · 3 terverifikasi · 1 diajukan · 1 draf", so verified comes first. */
const ORDER: EntryStatus[] = ['verified', 'submitted', 'draft', 'returned'];

export function EntryCountFooter({ countsByStatus }: { countsByStatus: Record<EntryStatus, number> }) {
  const total = ORDER.reduce((sum, status) => sum + (countsByStatus[status] ?? 0), 0);
  const parts = ORDER.filter((status) => (countsByStatus[status] ?? 0) > 0).map(
    (status) => `${formatNumberId(countsByStatus[status] ?? 0)} ${entryStatusLabels[status].toLowerCase()}`,
  );

  return <p className="text-[13px] leading-[19px] text-muted-foreground">{[`${formatNumberId(total)} entri`, ...parts].join(' · ')}</p>;
}
