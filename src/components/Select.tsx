import { useEffect, useId, useRef, useState, type KeyboardEvent, type RefObject } from 'react';

export interface Option<T> { value: T; label: string }

const ROW_HEIGHT = 42;
const MAX_LIST_HEIGHT = 280;

/** Open state, outside-click closing and highlighted row, shared by both kinds of dropdown. */
function useDropdown(anchor: RefObject<HTMLDivElement>) {
  const [open, setOpen] = useState(false);
  const [up, setUp] = useState(false);
  const [active, setActive] = useState(-1);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !anchor.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open, anchor]);

  const show = (count: number, index: number) => {
    const box = anchor.current?.getBoundingClientRect();
    if (box) {
      const needed = Math.min(MAX_LIST_HEIGHT, count * ROW_HEIGHT + 12) + 8;
      setUp(window.innerHeight - box.bottom < needed && box.top > needed);
    }
    setActive(index);
    setOpen(true);
  };
  return { open, setOpen, up, active, setActive, show };
}

function Listbox<T extends string | number>({ id, labelId, options, selected, active, up, onHover, onPick }: {
  id: string; labelId: string; options: Option<T>[]; selected: T; active: number; up: boolean;
  onHover: (i: number) => void; onPick: (v: T) => void;
}) {
  const ref = useRef<HTMLUListElement>(null);
  useEffect(() => {
    ref.current?.children[active]?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  return (
    // Keeps focus on the field while the list is clicked.
    <ul ref={ref} id={id} role="listbox" aria-labelledby={labelId} className={`select-pop ${up ? 'up' : ''}`} onMouseDown={(e) => e.preventDefault()}>
      {options.map((o, i) => (
        <li
          key={o.value} id={`${id}-${i}`} role="option" aria-selected={o.value === selected}
          className={i === active ? 'active' : ''} onMouseMove={() => i !== active && onHover(i)} onClick={() => onPick(o.value)}
        >
          {o.label}
        </li>
      ))}
    </ul>
  );
}

/** Styled replacement for a labelled <select>. */
export function Select<T extends string | number>({ label, value, options, onChange }: {
  label: string; value: T; options: Option<T>[]; onChange: (v: T) => void;
}) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const { open, setOpen, up, active, setActive, show } = useDropdown(box);
  const index = options.findIndex((o) => o.value === value);
  const last = options.length - 1;

  const pick = (v: T) => {
    setOpen(false);
    if (v !== value) onChange(v);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        show(options.length, Math.max(0, index));
      }
      return;
    }
    if (e.key === 'Tab') return setOpen(false);
    if (e.key === 'Escape') setOpen(false);
    else if (e.key === 'Enter' || e.key === ' ') { if (options[active]) pick(options[active].value); }
    else if (e.key === 'ArrowDown') setActive(Math.min(last, active + 1));
    else if (e.key === 'ArrowUp') setActive(Math.max(0, active - 1));
    else if (e.key === 'Home') setActive(0);
    else if (e.key === 'End') setActive(last);
    else {
      const match = e.key.length === 1 ? options.findIndex((o) => o.label.toLowerCase().startsWith(e.key.toLowerCase())) : -1;
      if (match < 0) return;
      setActive(match);
    }
    e.preventDefault();
  };

  return (
    <div className="field">
      <span id={`${id}-label`} onClick={() => button.current?.focus()}>{label}</span>
      <div className="select" ref={box}>
        <button
          ref={button} type="button" className="select-btn" role="combobox" aria-haspopup="listbox" aria-expanded={open}
          aria-controls={`${id}-list`} aria-labelledby={`${id}-label`} aria-activedescendant={open ? `${id}-list-${active}` : undefined}
          onClick={() => (open ? setOpen(false) : show(options.length, Math.max(0, index)))} onKeyDown={onKeyDown}
          onBlur={() => setOpen(false)}
        >
          {options[index]?.label ?? String(value)}
        </button>
        {open && (
          <Listbox id={`${id}-list`} labelId={`${id}-label`} options={options} selected={value} active={active} up={up} onHover={setActive} onPick={pick} />
        )}
      </div>
    </div>
  );
}

/** Text field with a styled list of suggestions; any other text is fine too. */
export function SuggestInput({ label, value, suggestions, onChange, placeholder, disabled }: {
  label: string; value: string; suggestions: string[]; onChange: (v: string) => void; placeholder?: string; disabled?: boolean;
}) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const { open, setOpen, up, active, setActive, show } = useDropdown(box);
  /** Opening shows every suggestion; typing narrows them down. */
  const [filtering, setFiltering] = useState(false);
  const matching = (text: string) => suggestions.filter((s) => s.toLowerCase().includes(text.trim().toLowerCase()));
  const options = (filtering ? matching(value) : suggestions).map((s) => ({ value: s, label: s }));
  const visible = open && options.length > 0;

  const openAll = () => {
    setFiltering(false);
    show(suggestions.length, suggestions.indexOf(value));
  };
  const pick = (v: string) => {
    setOpen(false);
    onChange(v);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (!visible) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        openAll();
      }
      return;
    }
    if (e.key === 'Escape') setOpen(false);
    else if (e.key === 'Enter' && options[active]) pick(options[active].value);
    else if (e.key === 'ArrowDown') setActive(Math.min(options.length - 1, active + 1));
    else if (e.key === 'ArrowUp') setActive(Math.max(0, active - 1));
    else return;
    e.preventDefault();
  };

  return (
    <div className="field">
      <span id={`${id}-label`} onClick={() => input.current?.focus()}>{label}</span>
      <div className="select" ref={box}>
        <input
          ref={input} className="select-input" role="combobox" aria-autocomplete="list" aria-expanded={visible} autoComplete="off"
          aria-controls={`${id}-list`} aria-labelledby={`${id}-label`}
          aria-activedescendant={visible && active >= 0 ? `${id}-list-${active}` : undefined}
          value={value} placeholder={placeholder} disabled={disabled}
          onChange={(e) => {
            onChange(e.target.value);
            setFiltering(true);
            show(matching(e.target.value).length, -1);
          }}
          onClick={() => !open && openAll()} onKeyDown={onKeyDown} onBlur={() => setOpen(false)}
        />
        {visible && (
          <Listbox id={`${id}-list`} labelId={`${id}-label`} options={options} selected={value} active={active} up={up} onHover={setActive} onPick={pick} />
        )}
      </div>
    </div>
  );
}
