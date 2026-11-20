'use client';

import { CircleAlert, Loader2 } from 'lucide-react';
import { formatNumberId } from '@shared/format/format-number-id';
import { Button } from '../../../shared/components/ui/button';

export function BulkVerifyBar({
  selectedCount,
  isPending,
  errorMessage,
  onVerifyAll,
  onClear,
}: {
  selectedCount: number;
  isPending?: boolean;
  /** The atomic-conflict message (FR-09 AC5), shown here as well as in the toast per DESIGN §11.9. */
  errorMessage?: string | null;
  onVerifyAll: () => void;
  onClear: () => void;
}) {
  if (selectedCount === 0) return null;

  return (
    <div className="flex flex-col gap-2 rounded-md bg-brand-50 px-4 py-2.5">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm font-medium">{formatNumberId(selectedCount)} dipilih</span>
        <Button size="sm" onClick={onVerifyAll} disabled={isPending}>
          {isPending ? <Loader2 aria-hidden className="animate-spin" /> : null}
          Verifikasi Semua
        </Button>
        <Button size="sm" variant="ghost" onClick={onClear} disabled={isPending}>
          Batal
        </Button>
      </div>
      {errorMessage ? (
        <p className="flex items-center gap-1.5 text-[13px] leading-[19px] text-destructive">
          <CircleAlert aria-hidden className="size-3.5 shrink-0" />
          {errorMessage}
        </p>
      ) : null}
    </div>
  );
}
