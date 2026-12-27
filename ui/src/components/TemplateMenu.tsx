import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { Template } from '../ipc';
import { DuckPicture } from './DuckPicture';
import { SidebarIcon } from './SidebarIcon';
import { useShortcutKeys } from '../stores/keys';
import { tr } from '../i18n';

interface TemplateMenuProps {
  templates: Template[];
  /** Id of the template the configuration looks like now, if any. */
  current: string | null;
  onPick: (id: string) => void;
  /** The menu closed, chosen or not: the keyboard goes back to the terminal. */
  onDone: () => void;
  /** Classes of a row of the sidebar, so the button looks like the others. */
  rowClass: string;
}

/**
 * The menu of looks: each one drawn with its own duck, on its own colours,
 * with its name in its own letter. Seeing a look is what helps to choose it.
 *
 * It opens above its button, at the bottom of the sidebar. Keyboard: the
 * arrows move, Enter chooses, Escape closes; Ctrl+Shift+P opens it from
 * anywhere (see `openMenu` in App).
 */
export function TemplateMenu({ templates, current, onPick, onDone, rowClass }: TemplateMenuProps) {
  const keysOf = useShortcutKeys();
  const [open, setOpen] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const close = (back: boolean) => {
    setOpen(false);
    if (back) onDone();
  };

  // On opening, the current look (or the first) has the keyboard.
  useEffect(() => {
    if (!open) return;
    const items = [
      ...(listRef.current?.querySelectorAll<HTMLButtonElement>('[role=menuitemradio]') ?? []),
    ];
    (items.find((item) => item.getAttribute('aria-checked') === 'true') ?? items[0])?.focus();
    // A click anywhere else closes it.
    const outside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!listRef.current?.contains(target) && !buttonRef.current?.contains(target))
        setOpen(false);
    };
    document.addEventListener('mousedown', outside);
    return () => document.removeEventListener('mousedown', outside);
  }, [open]);

  const onKeyDown = (event: KeyboardEvent) => {
    const items = [
      ...(listRef.current?.querySelectorAll<HTMLButtonElement>('[role=menuitemradio]') ?? []),
    ];
    const at = items.indexOf(document.activeElement as HTMLButtonElement);
    const go = (index: number) => items[(index + items.length) % items.length]?.focus();
    if (event.key === 'ArrowDown') go(at + 1);
    else if (event.key === 'ArrowUp') go(at - 1);
    else if (event.key === 'Home') go(0);
    else if (event.key === 'End') go(items.length - 1);
    else if (event.key === 'Escape' || event.key === 'Tab') close(true);
    else return;
    event.preventDefault();
    // App shortcuts and the terminal stay out of it.
    event.stopPropagation();
  };

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        type="button"
        data-menu="templates"
        aria-haspopup="menu"
        aria-expanded={open}
        title={tr(
          `Plantillas de aspecto (${keysOf('templates-menu')}). Cambian colores, letra y patito; lo demás de tu configuración se queda, y se guarda una copia de la anterior.`,
          `Look templates (${keysOf('templates-menu')}). They change colours, letter and duck; the rest of your settings stays, and a copy of the previous one is kept.`,
        )}
        onClick={() => setOpen((was) => !was)}
        className={rowClass}
      >
        <SidebarIcon name="templates" />
        <span className="min-w-0 flex-1 truncate">{tr('Plantillas', 'Templates')}</span>
        <SidebarIcon name={open ? 'up' : 'down'} size={1} />
      </button>

      {open && (
        <div
          ref={listRef}
          role="menu"
          aria-label={tr('Plantillas de aspecto', 'Look templates')}
          onKeyDown={onKeyDown}
          className="absolute inset-x-0 bottom-full z-20 mb-[0.4em] grid gap-[0.3em] rounded-xl border border-fg/15 bg-bg p-[0.4em] shadow-xl"
        >
          {templates.map((template) => {
            const look = template.look;
            const checked = template.id === current;
            return (
              <button
                key={template.id}
                type="button"
                role="menuitemradio"
                aria-checked={checked}
                title={template.about}
                onClick={() => {
                  onPick(template.id);
                  close(true);
                }}
                className={`flex items-center gap-[0.7em] rounded-lg px-[0.6em] py-[0.35em] text-left outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  checked ? 'ring-2 ring-accent' : 'hover:brightness-110'
                }`}
                // Each look on its own colours and in its own letter.
                style={
                  look
                    ? {
                        background: look.theme.background,
                        color: look.theme.title,
                        fontFamily: look.font_family,
                      }
                    : undefined
                }
              >
                {look && <DuckPicture look={look.theme} dot="0.09em" />}
                <span className="min-w-0 flex-1 truncate">{template.name}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
