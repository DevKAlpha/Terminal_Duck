import type { ReactNode } from 'react';
import type { MenuGroup, MenuItem } from '../stores/menu';

interface NewTabMenuProps {
  /** What a new tab can be: shells, agents, installs. */
  menu: MenuGroup[];
  onPick: (item: MenuItem) => void;
  /** What the control says to a screen reader, and in its tooltip. */
  label: string;
  title: string;
  /** Name the keyboard shortcuts find the menu by (`data-menu`). */
  name?: string;
  /** Classes of the visible control. */
  className: string;
  /** What the control shows: a "+" or an icon. */
  children: ReactNode;
}

/**
 * A "+" that asks what the new terminal should be: which shell, or which AI
 * agent. The list is a native select laid over the control, invisible:
 * keyboard and screen-reader support for free, and the control looks like
 * any other button.
 */
export function NewTabMenu({
  menu,
  onPick,
  label,
  title,
  name,
  className,
  children,
}: NewTabMenuProps) {
  const items = menu.flatMap((group) => group.items);
  return (
    <div
      title={title}
      className={`relative focus-within:ring-2 focus-within:ring-accent ${className}`}
    >
      {children}
      <select
        data-menu={name}
        aria-label={label}
        value=""
        onChange={(event) => {
          const item = items.find((candidate) => candidate.key === event.target.value);
          if (item) onPick(item);
        }}
        className="absolute inset-0 size-full cursor-pointer opacity-0"
      >
        <option value="" disabled hidden>
          {label}
        </option>
        {menu
          .filter((group) => group.items.length > 0)
          .map((group) => (
            <optgroup key={group.label} label={group.label} className="bg-bg text-fg">
              {group.items.map((item) => (
                <option key={item.key} value={item.key} className="bg-bg text-fg">
                  {item.label}
                </option>
              ))}
            </optgroup>
          ))}
      </select>
    </div>
  );
}
