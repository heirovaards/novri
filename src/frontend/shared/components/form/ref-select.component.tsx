'use client';

import { useState } from 'react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { Input } from '../ui/input';

const NONE_VALUE = '__none__';
const CUSTOM_VALUE = '__custom__';

/**
 * A reference-list select — optionally with a trailing "Lainnya…" option (DESIGN §5's components
 * table) that reveals a free-text input, for the instrument's "select(ref) or 'Lainnya' + text" ID
 * fields (PRD §8.6/§8.7, §2.C, §2.D). `allowCustom` is off by default, so every existing caller
 * that only ever picks from the reference list is unaffected.
 */
export function RefSelect({
  id,
  value,
  onChange,
  options,
  placeholder = 'Pilih…',
  allowEmpty = true,
  emptyLabel = '—',
  disabled,
  allowCustom = false,
  customValue = '',
  onCustomChange,
  customLabel = 'Lainnya…',
  customPlaceholder = 'Tuliskan…',
}: {
  id?: string;
  value: string | null | undefined;
  onChange: (value: string | null) => void;
  options: { id: string; label: string }[];
  placeholder?: string;
  allowEmpty?: boolean;
  emptyLabel?: string;
  disabled?: boolean;
  allowCustom?: boolean;
  /** The revealed text, while `allowCustom` is on. */
  customValue?: string | null;
  onCustomChange?: (value: string) => void;
  customLabel?: string;
  customPlaceholder?: string;
}) {
  // An empty `customValue` cannot tell "Lainnya just picked, not typed yet" apart from "nothing
  // picked at all", so which mode is active has to be its own bit of state, seeded once from
  // whichever of `value` / `customValue` the record already carries.
  const [customSelected, setCustomSelected] = useState(() => allowCustom && !value && !!customValue);

  const selected = customSelected ? CUSTOM_VALUE : value ?? NONE_VALUE;

  function handleChange(next: string) {
    if (next === CUSTOM_VALUE) {
      setCustomSelected(true);
      onChange(null);
      return;
    }
    setCustomSelected(false);
    onChange(next === NONE_VALUE ? null : next);
    onCustomChange?.('');
  }

  return (
    <div className="flex flex-col gap-2">
      <Select value={selected} onValueChange={handleChange} disabled={disabled}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {allowEmpty ? <SelectItem value={NONE_VALUE}>{emptyLabel}</SelectItem> : null}
          {options.map((option) => (
            <SelectItem key={option.id} value={option.id}>
              {option.label}
            </SelectItem>
          ))}
          {allowCustom ? <SelectItem value={CUSTOM_VALUE}>{customLabel}</SelectItem> : null}
        </SelectContent>
      </Select>
      {allowCustom && customSelected ? (
        <Input value={customValue ?? ''} placeholder={customPlaceholder} disabled={disabled} onChange={(event) => onCustomChange?.(event.target.value)} />
      ) : null}
    </div>
  );
}
