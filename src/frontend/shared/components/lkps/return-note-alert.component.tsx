import { Undo2 } from 'lucide-react';
import { formatDateTimeId } from '@shared/format/format-date-time-id';
import { Alert, AlertDescription, AlertTitle } from '../ui/alert';

export function ReturnNoteAlert({ returnedBy, returnedAt, note }: { returnedBy: string; returnedAt: Date | string; note: string }) {
  return (
    <Alert variant="danger">
      <Undo2 aria-hidden />
      <AlertTitle>
        Dikembalikan oleh {returnedBy} · {formatDateTimeId(returnedAt)}
      </AlertTitle>
      <AlertDescription>{note}</AlertDescription>
    </Alert>
  );
}
