import { useEffect, useRef, useState } from 'react';
import { setShortcut } from '../ipc';
import { useBindings } from '../stores/keys';
import { useSettings } from '../stores/settings';
import {
  ACTIONS,
  checkCombo,
  comboOf,
  FIXED_KEYS,
  forAction,
  formatCombo,
  GROUPS,
  groupText,
  keysText,
  type Combo,
  type ShortcutId,
} from '../stores/shortcuts';
import { tr } from '../i18n';

interface ShortcutsPanelProps {
  onClose: () => void;
}

/** What the panel has to say about one shortcut. */
interface Note {
  id: ShortcutId;
  kind: 'error' | 'warning' | 'saved';
  text: string;
  /** For a warning: the keys waiting for «Usar igualmente». */
  combo?: Combo;
}

const kbd = 'rounded border bg-fg/5 px-1.5 py-0.5 font-mono text-xs whitespace-nowrap';
const button =
  'rounded px-1.5 py-0.5 text-xs text-fg/70 outline-none hover:bg-fg/10 hover:text-fg focus-visible:ring-2 focus-visible:ring-accent';

/**
 * The list of keyboard shortcuts, over the window, where each one can be
 * changed: «Cambiar», then the new keys. The keys are checked (a key that
 * only types, one another shortcut uses) and saved in `[shortcuts]` of the
 * configuration file, which then comes back to every window like any edit.
 *
 * It closes with Escape, with F1 (or the keys of «help») or with a click
 * outside. While it waits for keys, those keys are not shortcuts.
 */
export function ShortcutsPanel({ onClose }: ShortcutsPanelProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const { bindings, ignored } = useBindings();
  const custom = useSettings((state) => state.config?.shortcuts) ?? {};
  const setCapture = useSettings((state) => state.setShortcutCapture);
  const [editing, setEditing] = useState<ShortcutId | null>(null);
  const [note, setNote] = useState<Note | null>(null);

  // The keyboard goes into the panel, so that Escape and Tab work in it.
  useEffect(() => closeRef.current?.focus(), []);

  async function save(id: ShortcutId, keys: string | null, saved: string) {
    try {
      await setShortcut(id, keys);
      setNote({ id, kind: 'saved', text: saved });
      // «Restablecer» goes away with the change: the keyboard stays on the row.
      if (keys === null)
        listRef.current?.querySelector<HTMLElement>(`[data-change="${id}"]`)?.focus();
    } catch (error) {
      setNote({
        id,
        kind: 'error',
        text: tr(`No se pudo guardar: ${String(error)}`, `Could not save: ${String(error)}`),
      });
    }
  }

  // Waiting for keys: every key press is read here first, and goes nowhere else.
  useEffect(() => {
    if (!editing) return;
    setCapture(true);
    const onKey = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();
      if (event.key === 'Escape' && !event.ctrlKey && !event.altKey && !event.shiftKey) {
        setEditing(null);
        setNote(null);
        return;
      }
      const pressed = comboOf(event);
      if (!pressed) return; // Ctrl, Shift or Alt alone: the combination is not complete yet.
      const combo = forAction(editing, pressed);
      const check = checkCombo(combo, editing, bindings);
      if (check.error) {
        setNote({ id: editing, kind: 'error', text: `${formatCombo(combo)}: ${check.error}` });
        return;
      }
      setEditing(null);
      if (check.warning) {
        setNote({
          id: editing,
          kind: 'warning',
          text: `${formatCombo(combo)}: ${check.warning}`,
          combo,
        });
        return;
      }
      void save(
        editing,
        formatCombo(combo),
        tr(`Ahora es ${formatCombo(combo)}.`, `Now it is ${formatCombo(combo)}.`),
      );
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      setCapture(false);
    };
  }, [editing, bindings, setCapture]);

  const changed = Object.keys(custom).filter((id) => ACTIONS.some((action) => action.id === id));

  async function resetAll() {
    for (const id of changed) await setShortcut(id, null);
    setNote(null);
    // The button goes away with the changes: the keyboard stays in the panel.
    closeRef.current?.focus();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-bg/80 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="shortcuts-title"
        className="flex max-h-full w-full max-w-5xl flex-col rounded border border-fg/20 bg-bg text-sm shadow-lg"
      >
        <header className="flex shrink-0 items-center gap-3 border-b border-fg/10 py-2 pr-2 pl-4">
          <h2 id="shortcuts-title" className="font-semibold">
            {tr('Atajos de teclado', 'Keyboard shortcuts')}
          </h2>
          <p className="min-w-0 flex-1 truncate text-xs text-fg/60">
            {tr(
              '«Cambiar» y pulsa la combinación nueva. Se guarda en [shortcuts] del archivo de configuración.',
              '«Change» and press the new combination. It is saved in [shortcuts] of the settings file.',
            )}
          </p>
          {changed.length > 0 && (
            <button type="button" onClick={() => void resetAll()} className={button}>
              {tr('Restablecer todos', 'Reset all')}
            </button>
          )}
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="rounded px-2 py-1 text-fg/70 outline-none hover:bg-fg/10 hover:text-fg focus-visible:ring-2 focus-visible:ring-accent"
          >
            {tr('Cerrar (Esc)', 'Close (Esc)')}
          </button>
        </header>

        {ignored.length > 0 && (
          <p role="status" className="border-b border-fg/10 px-4 py-2 text-xs text-yellow-300">
            {tr(
              'En [shortcuts] hay líneas que no se entienden y no se usan:',
              'In [shortcuts] there are lines that are not understood and not used:',
            )}{' '}
            {ignored.join(', ')}.
          </p>
        )}

        <div
          ref={listRef}
          className="grid min-h-0 gap-x-8 gap-y-4 overflow-y-auto p-4 lg:grid-cols-2"
        >
          {GROUPS.map((group) => (
            <div key={group}>
              <h3 className="mb-1.5 text-xs tracking-wide text-fg/60 uppercase">
                {groupText(group)}
              </h3>
              <ul className="space-y-1">
                {ACTIONS.filter((action) => action.group === group).map((action) => {
                  const isChanged = action.id in custom;
                  const waiting = editing === action.id;
                  const said = note?.id === action.id ? note : null;
                  return (
                    <li key={action.id}>
                      <div className="flex items-center gap-2">
                        {/* One mark per combination: a shortcut can have several. */}
                        <span className="flex w-44 shrink-0 flex-wrap gap-1">
                          {(waiting
                            ? [tr('Pulsa la combinación…', 'Press the combination…')]
                            : (bindings.get(action.id) ?? []).map(formatCombo)
                          ).map((keys) => (
                            <kbd
                              key={keys}
                              className={`${kbd} ${waiting ? 'border-accent text-accent' : isChanged ? 'border-accent/60' : 'border-fg/20'}`}
                            >
                              {keys}
                            </kbd>
                          ))}
                        </span>
                        <span className="min-w-0 flex-1 text-fg/80">{action.what}</span>
                        {waiting ? (
                          <button
                            type="button"
                            className={button}
                            onClick={() => {
                              setEditing(null);
                              setNote(null);
                            }}
                          >
                            {tr('Cancelar (Esc)', 'Cancel (Esc)')}
                          </button>
                        ) : (
                          <button
                            type="button"
                            className={button}
                            aria-label={tr(
                              `Cambiar el atajo de «${action.what}»`,
                              `Change the shortcut of «${action.what}»`,
                            )}
                            data-change={action.id}
                            onClick={() => {
                              setNote(null);
                              setEditing(action.id);
                            }}
                          >
                            {tr('Cambiar', 'Change')}
                          </button>
                        )}
                        {isChanged && !waiting && (
                          <button
                            type="button"
                            className={button}
                            aria-label={tr(
                              `Restablecer el atajo de «${action.what}»`,
                              `Reset the shortcut of «${action.what}»`,
                            )}
                            onClick={() =>
                              void save(
                                action.id,
                                null,
                                tr(
                                  `Vuelve a ser ${action.defaults.join(' o ')}.`,
                                  `It is ${action.defaults.join(' or ')} again.`,
                                ),
                              )
                            }
                          >
                            {tr('Restablecer', 'Reset')}
                          </button>
                        )}
                      </div>
                      {said && (
                        <div
                          role={said.kind === 'saved' ? 'status' : 'alert'}
                          className={`mt-0.5 ml-46 flex items-center gap-2 text-xs ${said.kind === 'saved' ? 'text-fg/60' : 'text-yellow-300'}`}
                        >
                          <span className="min-w-0 flex-1">{said.text}</span>
                          {said.kind === 'warning' && said.combo && (
                            <>
                              <button
                                type="button"
                                className={button}
                                onClick={() =>
                                  void save(
                                    action.id,
                                    formatCombo(said.combo!),
                                    tr(
                                      `Ahora es ${formatCombo(said.combo!)}.`,
                                      `Now it is ${formatCombo(said.combo!)}.`,
                                    ),
                                  )
                                }
                              >
                                {tr('Usar igualmente', 'Use it anyway')}
                              </button>
                              <button
                                type="button"
                                className={button}
                                onClick={() => setEditing(action.id)}
                              >
                                {tr('Elegir otra', 'Choose another')}
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
                {group === GROUPS[GROUPS.length - 1] &&
                  FIXED_KEYS.map((fixed) => (
                    <li key={fixed.keys} className="flex items-center gap-2">
                      <span className="w-44 shrink-0">
                        <kbd className={`${kbd} border-fg/20`}>{keysText(fixed.keys)}</kbd>
                      </span>
                      <span className="min-w-0 flex-1 text-fg/80">{fixed.what}</span>
                    </li>
                  ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
