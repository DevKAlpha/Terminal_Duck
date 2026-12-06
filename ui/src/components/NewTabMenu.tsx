import type { ReactNode } from 'react';
import type { MenuGroup, MenuItem } from '../stores/menu';
import { PopupMenu } from './PopupMenu';

interface NewTabMenuProps {
  /** What a new tab can be: shells, agents, installs. */
  menu: MenuGroup[];
  onPick: (item: MenuItem) => void;
  /** The menu closed without a choice: the keyboard goes back to the terminal. */
  onDone?: () => void;
  /** What the control says to a screen reader. */
  label: string;
  /** Its tooltip. */
  title: string;
  /** Name the keyboard shortcuts find the menu by (`data-menu`). */
  name?: string;
  /** Classes of the visible control. */
  className: string;
  /** What the control shows: a "+" or an icon. */
  children: ReactNode;
}

/** A "+" that asks what the new terminal should be: which shell, or which AI agent. */
export function NewTabMenu({
  menu,
  onPick,
  onDone,
  label,
  title,
  name,
  className,
  children,
}: NewTabMenuProps) {
  const items = menu.flatMap((group) => group.items);
  return (
    <PopupMenu
      groups={menu.map((group) => ({
        label: group.label,
        items: group.items.map((item) => ({ key: item.key, label: item.label })),
      }))}
      onPick={(key) => {
        const item = items.find((candidate) => candidate.key === key);
        if (item) onPick(item);
      }}
      onDone={onDone}
      label={label}
      title={title}
      name={name}
      className={`outline-none focus-visible:ring-2 focus-visible:ring-accent ${className}`}
    >
      {children}
    </PopupMenu>
  );
}
