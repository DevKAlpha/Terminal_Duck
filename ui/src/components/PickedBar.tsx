import { useState } from 'react';
import { panelTextSize } from '../stores/settings';
import { NameInput } from './NameInput';
import { tr } from '../i18n';

interface PickedBarProps {
  /** How many terminals are picked. */
  count: number;
  /** Name of their project, or `null` when they are outside projects. */
  project: string | null;
  /** The name a new set gets unless the user types another. */
  defaultName: string;
  /** Groups the picked terminals in a set named `name`. */
  onCreate: (name: string) => void;
  /** Lets go of the picked terminals. */
  onCancel: () => void;
  /** Font of the look in use, as in the sidebar. */
  fontFamily?: string;
  fontSize?: number;
}

const focusRing = 'outline-none focus-visible:ring-2 focus-visible:ring-accent';
const button = `shrink-0 rounded-md border border-fg/25 px-2 py-0.5 hover:bg-fg/10 hover:text-fg ${focusRing}`;

/**
 * The line under the tabs while terminals are picked with Ctrl+click or
 * Shift+click: how many, and the choice to group them in a set of their
 * project. A set is made only when the user asks for one.
 */
export function PickedBar(props: PickedBarProps) {
  const { count, project } = props;
  const [naming, setNaming] = useState(false);
  return (
    <div
      role="region"
      aria-label={tr('Terminales elegidas', 'Chosen terminals')}
      style={
        props.fontFamily && props.fontSize
          ? { fontFamily: props.fontFamily, fontSize: panelTextSize(props.fontSize) }
          : undefined
      }
      className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-fg/10 bg-accent/10 px-3 py-1.5 text-sm"
    >
      <span className="font-medium">
        {count === 1
          ? tr('1 terminal elegida', '1 terminal chosen')
          : tr(`${count} terminales elegidas`, `${count} terminals chosen`)}
        {project !== null && tr(` en «${project}»`, ` in «${project}»`)}
      </span>
      {project === null ? (
        <span className="text-fg/65">
          {tr(
            'Los conjuntos son de un proyecto, y estas terminales están en General.',
            'Sets belong to a project, and these terminals are in General.',
          )}
        </span>
      ) : count < 2 ? (
        <span className="text-fg/65">
          {tr(
            'Elige otra con Ctrl+clic, o todas las de en medio con Mayús+clic.',
            'Choose another with Ctrl+click, or all the ones in between with Shift+click.',
          )}
        </span>
      ) : naming ? (
        <span className="flex min-w-[14em] items-center gap-2">
          <NameInput
            initial={props.defaultName}
            label={tr('Nombre del conjunto nuevo', 'Name of the new set')}
            onDone={(name) => {
              setNaming(false);
              if (name) props.onCreate(name);
            }}
          />
          <span className="shrink-0 text-fg/55">
            {tr('Enter lo crea, Esc no', 'Enter creates it, Esc does not')}
          </span>
        </span>
      ) : (
        <button type="button" onClick={() => setNaming(true)} className={button}>
          {tr('Crear conjunto', 'Create set')}
        </button>
      )}
      {!naming && (
        <button
          type="button"
          onClick={props.onCancel}
          title={tr('Dejar de elegir terminales', 'Stop choosing terminals')}
          className={`ml-auto ${button}`}
        >
          {tr('Cancelar', 'Cancel')}
        </button>
      )}
    </div>
  );
}
