import { CalendarOff } from 'lucide-react';

export function NoPeriodState() {
  return (
    <div className="flex flex-col items-center gap-3 py-16 text-center">
      <CalendarOff aria-hidden className="size-10 text-muted-foreground" />
      <p className="text-sm text-muted-foreground">Belum ada periode LKPS. Kaprodi perlu membuat periode terlebih dahulu.</p>
    </div>
  );
}
