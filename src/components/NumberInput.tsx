import { useState, type InputHTMLAttributes, type MouseEvent } from 'react';

/** Keeps only what can be part of a non-negative number; accepts "," as the decimal separator. */
export function cleanNumber(text: string, decimal = false): string {
  const [whole, ...rest] = text.replace(/,/g, '.').split('.');
  const digits = whole.replace(/\D/g, '');
  if (!decimal || rest.length === 0) return digits;
  return `${digits || '0'}.${rest.join('').replace(/\D/g, '')}`;
}

export const clampNumber = (n: number, min = 0, max = Infinity) => Math.min(max, Math.max(min, n));

/** Clicking or tabbing into a number selects it, so typing replaces it. */
export const selectOnFocus = {
  onFocus: (e: { currentTarget: HTMLInputElement }) => e.currentTarget.select(),
  onMouseDown: (e: MouseEvent<HTMLInputElement>) => {
    if (document.activeElement === e.currentTarget) return;
    // The browser would otherwise place the caret after focusing and drop the selection.
    e.preventDefault();
    e.currentTarget.focus();
  },
};

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type' | 'min' | 'max'> {
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  decimal?: boolean;
  /** The value an empty field stands for. Without it, an emptied field goes back to its last value. */
  emptyValue?: number;
}

/** Number field made for typing: limits apply on leaving the field, not on every keystroke. */
export function NumberInput({ value, onChange, min = 0, max = Infinity, decimal = false, emptyValue, ...rest }: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = value === emptyValue ? '' : String(value);

  const type = (text: string) => {
    const next = cleanNumber(text, decimal);
    setDraft(next);
    if (next === '') {
      if (emptyValue !== undefined) onChange(emptyValue);
      return;
    }
    const n = Number(next);
    if (n >= min && n <= max) onChange(n);
  };

  const commit = () => {
    if (draft) {
      const n = clampNumber(Number(draft), min, max);
      if (n !== value) onChange(n);
    }
    setDraft(null);
  };

  return (
    <input
      {...rest} {...selectOnFocus}
      type="text" inputMode={decimal ? 'decimal' : 'numeric'} autoComplete="off"
      value={draft ?? shown}
      onChange={(e) => type(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && commit()}
    />
  );
}
