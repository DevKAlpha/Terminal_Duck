import { useRef, useState } from 'react';

interface NameInputProps {
  initial: string;
  label: string;
  onDone: (name: string | null) => void;
  className?: string;
  /** An empty name is handed back as `''` instead of keeping the old one. */
  allowEmpty?: boolean;
}

const focusRing = 'outline-none focus-visible:ring-2 focus-visible:ring-accent';

/**
 * A text box that replaces a name while the user edits it: Enter or leaving
 * it keeps the name, Escape keeps the old one. An empty name keeps the old
 * one too, unless `allowEmpty`. It ends once: giving the keyboard back to the terminal after
 * Escape makes the box lose the focus, and that must not keep the name.
 */
export function NameInput({
  initial,
  label,
  onDone,
  className = '',
  allowEmpty = false,
}: NameInputProps) {
  const [value, setValue] = useState(initial);
  const ended = useRef(false);
  const end = (name: string | null) => {
    if (ended.current) return;
    ended.current = true;
    onDone(name);
  };
  const commit = () => end(allowEmpty ? value.trim() : value.trim() || null);
  return (
    <input
      autoFocus
      aria-label={label}
      value={value}
      onChange={(event) => setValue(event.target.value)}
      onFocus={(event) => event.target.select()}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') commit();
        if (event.key === 'Escape') end(null);
        // Keep app shortcuts and the terminal out of the typing.
        event.stopPropagation();
      }}
      className={`min-w-0 flex-1 rounded-md bg-fg/10 px-1 select-text ${focusRing} ${className}`}
    />
  );
}
