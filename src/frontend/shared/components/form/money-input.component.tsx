'use client';

import { cn } from 'cn';
import { formatNumberId } from '@shared/format/format-number-id';
import { formatRupiahJuta } from '@shared/format/format-rupiah-juta';
import { Input } from '../ui/input';

export type MoneyInputProps = {
  /** Integer rupiah, per TRD §9.4. The Rp juta conversion is display only. */
  value: number | undefined;
  onChange: (value: number | undefined) => void;
  disabled?: boolean;
  className?: string;
  // FormField clones its child with these three, so they must land on the real input.
} & Pick<React.ComponentProps<'input'>, 'id' | 'aria-describedby' | 'aria-invalid'>;

export function MoneyInput({ value, onChange, disabled, className, ...inputProps }: MoneyInputProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="relative">
        <span aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
          Rp
        </span>
        <Input
          {...inputProps}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          value={value === undefined ? '' : formatNumberId(value)}
          disabled={disabled}
          className={cn('pl-9 text-right tabular-nums', className)}
          onChange={(event) => {
            const digits = event.target.value.replace(/\D/g, '');
            onChange(digits === '' ? undefined : Number(digits));
          }}
        />
      </div>
      {value === undefined ? null : <p className="text-[13px] leading-[19px] text-muted-foreground">= {formatRupiahJuta(value)} juta</p>}
    </div>
  );
}
