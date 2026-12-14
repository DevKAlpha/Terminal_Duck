import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { nextByLetter, placeMenu } from '../stores/popupMenu';

/**
 * Where a menu is drawn to be measured: out of the window, but not hidden,
 * because a hidden element cannot take the keyboard.
 */
const OUT_OF_SIGHT: CSSProperties = { left: -10000, top: 0 };

/** One choice of a menu. */
export interface PopupItem {
  key: string;
  label: string;
  /** For a choice of one among several: whether it is the one chosen now. */
  checked?: boolean;
  /** Choosing it leaves the menu open: a setting for the choice that comes next. */
  stay?: boolean;
}

/** Choices under a heading. A group without `label` is a plain list. */
export interface PopupGroup {
  label?: string;
  items: PopupItem[];
}

interface PopupMenuProps {
  groups: PopupGroup[];
  onPick: (key: string) => void;
  /** The menu closed without a choice (Escape, Tab): the keyboard goes back. */
  onDone?: () => void;
  /** What the menu is, for screen readers. */
  label: string;
  /** Tooltip of the control. */
  title: string;
  /** Name the keyboard shortcuts find the control by (`data-menu`). */
  name?: string;
  /** Classes of the control, so it looks like its neighbours. */
  className: string;
  /** Where the menu opens, and which edge of the control it lines up with. */
  side?: 'below' | 'above';
  align?: 'start' | 'end';
  /** What the control shows. */
  children: ReactNode;
}

/**
 * A control that opens a list of choices, drawn by the app. The list takes
 * the width of its longest entry, in the letter of the control, and stays
 * inside the window: on the other side when there is no room, scrolling
 * when it is taller than the window.
 *
 * Keyboard: the arrows, Home and End move; Enter chooses; a letter jumps to
 * the next entry that starts with it; Escape and Tab close. A click outside
 * closes it too.
 */
export function PopupMenu({
  groups,
  onPick,
  onDone,
  label,
  title,
  name,
  className,
  side = 'below',
  align = 'start',
  children,
}: PopupMenuProps) {
  const [open, setOpen] = useState(false);
  const [style, setStyle] = useState<CSSProperties>(OUT_OF_SIGHT);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const shown = groups.filter((group) => group.items.length > 0);

  const items = () => [
    // Choices of one among several (`menuitemradio`) are reached too.
    ...(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role^=menuitem]') ?? []),
  ];

  // Measured once drawn out of the window, then put where it fits.
  useLayoutEffect(() => {
    if (!open || !buttonRef.current || !menuRef.current) return;
    const trigger = buttonRef.current.getBoundingClientRect();
    const font = getComputedStyle(buttonRef.current);
    const menu = menuRef.current.getBoundingClientRect();
    const place = placeMenu(
      trigger,
      { width: menu.width, height: menu.height },
      { width: window.innerWidth, height: window.innerHeight },
      side,
      align,
    );
    setStyle({
      left: place.left,
      top: place.top,
      maxHeight: place.maxHeight,
      // In the letter of the control: the menu lives at the end of the page.
      fontFamily: font.fontFamily,
    });
  }, [open, side, align]);

  useEffect(() => {
    if (!open) return;
    items()[0]?.focus();
    const outside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!menuRef.current?.contains(target) && !buttonRef.current?.contains(target)) close();
    };
    // A menu left where the window was is worse than a closed one.
    const resized = () => close();
    document.addEventListener('mousedown', outside);
    window.addEventListener('resize', resized);
    return () => {
      document.removeEventListener('mousedown', outside);
      window.removeEventListener('resize', resized);
    };
  }, [open]);

  function close() {
    setOpen(false);
    setStyle(OUT_OF_SIGHT);
  }

  const onKeyDown = (event: KeyboardEvent) => {
    const all = items();
    const at = all.indexOf(document.activeElement as HTMLButtonElement);
    const go = (index: number) => all[(index + all.length) % all.length]?.focus();
    if (event.key === 'ArrowDown') go(at + 1);
    else if (event.key === 'ArrowUp') go(at - 1);
    else if (event.key === 'Home') go(0);
    else if (event.key === 'End') go(all.length - 1);
    else if (event.key === 'Escape' || event.key === 'Tab') {
      close();
      if (onDone) onDone();
      else buttonRef.current?.focus();
    } else if (event.key.length === 1 && !event.ctrlKey && !event.altKey && !event.metaKey) {
      const next = nextByLetter(
        all.map((item) => item.textContent ?? ''),
        at,
        event.key,
      );
      if (next < 0) return;
      go(next);
    } else return;
    event.preventDefault();
    // App shortcuts and the terminal stay out of it.
    event.stopPropagation();
  };

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        data-menu={name}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        title={title}
        onClick={() => (open ? close() : setOpen(true))}
        className={className}
      >
        {children}
      </button>
      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={label}
            onKeyDown={onKeyDown}
            style={style}
            className="fixed z-40 w-max max-w-[calc(100vw-16px)] overflow-y-auto rounded-lg border border-fg/15 bg-bg p-1 text-sm text-fg shadow-xl"
          >
            {shown.map((group, index) => (
              <div
                key={group.label ?? index}
                role="group"
                aria-label={group.label}
                className={index > 0 ? 'mt-1 border-t border-fg/10 pt-1' : undefined}
              >
                {group.label && (
                  <div
                    aria-hidden
                    className="px-2.5 pt-1 pb-0.5 text-xs font-semibold tracking-wide text-fg/55"
                  >
                    {group.label}
                  </div>
                )}
                {group.items.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    role={item.checked === undefined ? 'menuitem' : 'menuitemradio'}
                    aria-checked={item.checked}
                    tabIndex={-1}
                    onClick={() => {
                      if (!item.stay) close();
                      onPick(item.key);
                    }}
                    className="flex w-full items-center gap-2 rounded-md px-2.5 py-1 text-left outline-none hover:bg-fg/10 focus:bg-fg/15"
                  >
                    {item.checked !== undefined && (
                      <span aria-hidden className="w-[1em] shrink-0 text-accent">
                        {item.checked ? '✓' : ''}
                      </span>
                    )}
                    <span className="min-w-0 flex-1">{item.label}</span>
                  </button>
                ))}
              </div>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
