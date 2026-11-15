import { Lock } from 'lucide-react';
import { formatDateId } from '@shared/format/format-date-id';

export function LockedPeriodBanner({ tsLabel, lockedAt }: { tsLabel: string; lockedAt: Date }) {
  return (
    <div className="mb-4 flex items-center gap-2 rounded-md bg-info-soft px-4 py-3 text-sm text-info-soft-fg">
      <Lock aria-hidden className="size-4 shrink-0" />
      <span>
        Periode {tsLabel} terkunci sejak {formatDateId(lockedAt)}. Data hanya dapat dilihat dan diekspor.
      </span>
    </div>
  );
}
