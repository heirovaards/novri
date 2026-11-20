'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CircleAlert, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { setTableNihilAction } from '@backend/features/period/actions/set-table-nihil.action';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../shared/components/ui/dialog';
import { Textarea } from '../../../shared/components/ui/textarea';
import { Button } from '../../../shared/components/ui/button';
import { Alert, AlertDescription } from '../../../shared/components/ui/alert';

/**
 * Marks an E or D table "Nihil" or clears the mark (FR-08 AC10). The table work header owns the
 * menu item; this component owns the dialog and the action, so a screen only has to say whether
 * the dialog is open.
 */
export function NihilToggle({
  tableCode,
  isNihil,
  open,
  onOpenChange,
}: {
  tableCode: string;
  isNihil: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [note, setNote] = useState('');
  const [isPending, setIsPending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  function handleOpenChange(next: boolean) {
    if (!next) {
      setNote('');
      setErrorMessage(null);
    }
    onOpenChange(next);
  }

  async function handleConfirm() {
    setIsPending(true);
    setErrorMessage(null);
    try {
      const result = await setTableNihilAction({ tableCode, isNihil: !isNihil, note: note.trim() === '' ? undefined : note.trim() });
      if (result.ok) {
        toast.success(isNihil ? 'Tanda Nihil dibatalkan.' : 'Tabel ditandai Nihil.');
        handleOpenChange(false);
        router.refresh();
        return;
      }
      // CONFLICT ("Hapus atau pindahkan entri terlebih dahulu.") and INVALID_INPUT both name
      // something the user must act on, so the dialog stays open and shows it inline as well —
      // DESIGN §11.9: a toast is never the only feedback for an error.
      setErrorMessage(result.message);
      toast.error(result.message);
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isNihil ? `Batalkan Nihil — Tabel ${tableCode}` : `Tandai Nihil — Tabel ${tableCode}`}</DialogTitle>
          <DialogDescription>
            {isNihil
              ? 'Tabel kembali dapat diisi dan statusnya dihitung ulang dari entri.'
              : 'Tabel ditandai tidak memiliki data untuk dilaporkan dan diekspor sebagai satu baris "Tidak ada data".'}
          </DialogDescription>
        </DialogHeader>
        {errorMessage ? (
          <Alert variant="danger">
            <CircleAlert aria-hidden />
            <AlertDescription>{errorMessage}</AlertDescription>
          </Alert>
        ) : null}
        {isNihil ? null : (
          <div className="flex flex-col gap-1.5">
            <label htmlFor="nihil-note" className="text-[13px] font-semibold text-foreground">
              Catatan (opsional)
            </label>
            <Textarea id="nihil-note" rows={3} value={note} onChange={(event) => setNote(event.target.value)} />
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => handleOpenChange(false)} disabled={isPending}>
            Batal
          </Button>
          <Button onClick={handleConfirm} disabled={isPending}>
            {isPending ? <Loader2 aria-hidden className="animate-spin" /> : null}
            {isNihil ? 'Batalkan Nihil' : 'Tandai Nihil'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
