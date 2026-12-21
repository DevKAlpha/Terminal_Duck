import { useState } from 'react';
import { panelTextSize } from '../stores/settings';
import { NameInput } from './NameInput';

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
      aria-label="Terminales elegidas"
      style={
        props.fontFamily && props.fontSize
          ? { fontFamily: props.fontFamily, fontSize: panelTextSize(props.fontSize) }
          : undefined
      }
      className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-fg/10 bg-accent/10 px-3 py-1.5 text-sm"
    >
      <span className="font-medium">
        {count === 1 ? '1 terminal elegida' : `${count} terminales elegidas`}
        {project !== null && ` en «${project}»`}
      </span>
      {project === null ? (
        <span className="text-fg/65">
          Los conjuntos son de un proyecto, y estas terminales están en General.
        </span>
      ) : count < 2 ? (
        <span className="text-fg/65">
          Elige otra con Ctrl+clic, o todas las de en medio con Mayús+clic.
        </span>
      ) : naming ? (
        <span className="flex min-w-[14em] items-center gap-2">
          <NameInput
            initial={props.defaultName}
            label="Nombre del conjunto nuevo"
            onDone={(name) => {
              setNaming(false);
              if (name) props.onCreate(name);
            }}
          />
          <span className="shrink-0 text-fg/55">Enter lo crea, Esc no</span>
        </span>
      ) : (
        <button type="button" onClick={() => setNaming(true)} className={button}>
          Crear conjunto
        </button>
      )}
      {!naming && (
        <button
          type="button"
          onClick={props.onCancel}
          title="Dejar de elegir terminales"
          className={`ml-auto ${button}`}
        >
          Cancelar
        </button>
      )}
    </div>
  );
}
