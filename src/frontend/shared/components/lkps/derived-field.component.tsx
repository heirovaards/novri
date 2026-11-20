import { Sigma } from 'lucide-react';

export function DerivedField({
  label,
  value,
  /** Completes the sentence "Dihitung otomatis dari …", e.g. "jumlah dana per tahun". */
  source,
}: {
  label: string;
  value: React.ReactNode;
  source?: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[13px] font-semibold text-foreground">{label}</span>
      <div className="flex items-center gap-2 rounded-md bg-muted px-3 py-2 text-sm">
        <Sigma aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        <span className="tabular-nums">{value}</span>
      </div>
      <p className="text-[13px] leading-[19px] text-muted-foreground">{source ? `Dihitung otomatis dari ${source}.` : 'Dihitung otomatis.'}</p>
    </div>
  );
}
