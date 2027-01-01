const focusRing = 'outline-none focus-visible:ring-2 focus-visible:ring-accent';

/** Something that is on or off, with what it means under its name. */
export function Switch(props: {
  label: string;
  about: string;
  on: boolean;
  disabled: boolean;
  onChange: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={props.on}
      disabled={props.disabled}
      onClick={props.onChange}
      className={`flex w-full items-start gap-3 rounded text-left disabled:opacity-60 ${focusRing}`}
    >
      <span
        aria-hidden="true"
        className={`relative mt-1 h-3.5 w-6 shrink-0 rounded-full transition-colors ${
          props.on ? 'bg-accent' : 'bg-fg/25'
        }`}
      >
        <span
          className={`absolute top-0.5 size-2.5 rounded-full bg-bg transition-[left] ${
            props.on ? 'left-3' : 'left-0.5'
          }`}
        />
      </span>
      <span className="min-w-0">
        {props.label}
        <span className="block text-xs text-fg/60">{props.about}</span>
      </span>
    </button>
  );
}
