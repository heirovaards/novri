'use client';

import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '../ui/dialog';
import { Textarea } from '../ui/textarea';
import { Button } from '../ui/button';

const NOTE_MIN_LENGTH = 10;

export function ReturnDialog({
  open,
  onOpenChange,
  entrySummary,
  isSubmitting,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entrySummary?: string;
  isSubmitting?: boolean;
  onConfirm: (note: string) => void;
}) {
  const [note, setNote] = useState('');
  const trimmedLength = note.trim().length;
  const isTooShort = trimmedLength < NOTE_MIN_LENGTH;

  function handleOpenChange(next: boolean) {
    if (!next) setNote('');
    onOpenChange(next);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{entrySummary ? `Kembalikan — ${entrySummary}` : 'Kembalikan entri'}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="return-note" className="text-[13px] font-semibold text-foreground">
            Catatan untuk pemilik entri
            <span className="text-destructive"> *</span>
          </label>
          <Textarea
            id="return-note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            aria-describedby="return-note-counter"
            aria-invalid={isTooShort}
            rows={4}
          />
          <p id="return-note-counter" className="text-[13px] leading-[19px] text-muted-foreground">
            {trimmedLength} karakter · minimum {NOTE_MIN_LENGTH}
          </p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => handleOpenChange(false)} disabled={isSubmitting}>
            Batal
          </Button>
          <Button onClick={() => onConfirm(note.trim())} disabled={isTooShort || isSubmitting}>
            {isSubmitting ? <Loader2 aria-hidden className="animate-spin" /> : null}
            Kembalikan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
