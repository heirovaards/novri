'use client';

import { History, Loader2 } from 'lucide-react';
import type { EntryStatus } from '@shared/types/entry-status.type';
import { Button } from '../ui/button';

export type EntryFormFooterProps = {
  /** Absent for an entry that does not exist yet. */
  status?: EntryStatus;
  /** Kaprodi's submit lands on `verified` (D-12), so the primary button says so. */
  isKaprodi?: boolean;
  /** Locked period or no permission to write: DESIGN §10 leaves only "Tutup". */
  readOnly?: boolean;
  isSavingDraft?: boolean;
  isSubmitting?: boolean;
  onCancel: () => void;
  onSaveDraft?: () => void;
  onSubmit?: () => void;
  /** Omitted for a new entry, which has no history yet. */
  onHistory?: () => void;
};

/** PRD §7.2 rule 1: an edit to a submitted or verified entry is always a re-submit. */
function allowsDraft(status: EntryStatus | undefined): boolean {
  return status === undefined || status === 'draft' || status === 'returned';
}

function submitLabel(status: EntryStatus | undefined, isKaprodi: boolean): string {
  if (isKaprodi) return 'Simpan & Verifikasi';
  if (status === 'submitted' || status === 'verified') return 'Simpan & Ajukan Ulang';
  return 'Ajukan';
}

export function EntryFormFooter({
  status,
  isKaprodi = false,
  readOnly = false,
  isSavingDraft = false,
  isSubmitting = false,
  onCancel,
  onSaveDraft,
  onSubmit,
  onHistory,
}: EntryFormFooterProps) {
  const isBusy = isSavingDraft || isSubmitting;
  const showSaveDraft = !readOnly && allowsDraft(status) && Boolean(onSaveDraft);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div>
        {onHistory ? (
          <Button type="button" variant="ghost" onClick={onHistory} disabled={isBusy}>
            <History aria-hidden /> Riwayat
          </Button>
        ) : null}
      </div>
      <div className="flex items-center gap-2">
        {readOnly ? (
          <Button type="button" variant="outline" onClick={onCancel}>
            Tutup
          </Button>
        ) : (
          <>
            <Button type="button" variant="outline" onClick={onCancel} disabled={isBusy}>
              Batal
            </Button>
            {showSaveDraft ? (
              <Button type="button" variant="secondary" onClick={onSaveDraft} disabled={isBusy}>
                {isSavingDraft ? <Loader2 aria-hidden className="animate-spin" /> : null}
                Simpan Draf
              </Button>
            ) : null}
            {onSubmit ? (
              <Button type="button" onClick={onSubmit} disabled={isBusy}>
                {isSubmitting ? <Loader2 aria-hidden className="animate-spin" /> : null}
                {submitLabel(status, isKaprodi)}
              </Button>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
