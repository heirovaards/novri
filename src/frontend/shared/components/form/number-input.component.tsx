'use client';

import { cn } from 'cn';
import { Input } from '../ui/input';

export function NumberInput({
  id,
  value,
  onChange,
  placeholder,
  disabled,
  className,
}: {
  id?: string;
  value: number | undefined;
  onChange: (value: number | undefined) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <Input
      id={id}
      type="text"
      inputMode="decimal"
      value={value ?? ''}
      placeholder={placeholder}
      disabled={disabled}
      className={cn('text-right tabular-nums', className)}
      onChange={(event) => {
        const raw = event.target.value.replace(',', '.');
        if (raw.trim() === '') {
          onChange(undefined);
          return;
        }
        const parsed = Number(raw);
        if (!Number.isNaN(parsed)) onChange(parsed);
      }}
    />
  );
}
