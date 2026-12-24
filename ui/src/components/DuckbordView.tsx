import { useEffect, useRef, useState } from 'react';
import {
  duckbordAgentsSet,
  duckbordShow,
  duckbordView,
  duckbordWeb,
  duckbordWebSet,
  type AgentReport,
  type BoardCard,
  type BoardColumn,
  type DuckbordState,
} from '../ipc';
import { duckbordProblem, isGone, isUnlinked, setUnlinked, useDuckbord } from '../stores/duckbord';
import { useTabs } from '../stores/tabs';

/** How often the board on screen is read again: changes of the agents show at once. */
const READ_EVERY_MS = 2000;

const focusRing =
  'outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent';
const button = `shrink-0 rounded border border-fg/20 px-2 py-1 text-xs hover:bg-fg/10 disabled:opacity-50 ${focusRing}`;

interface DuckbordViewProps {
  /** The project of the terminal in front, or `null` outside projects. */
  projectId: string | null;
  /** Opens a terminal of the project with its agent ready to work on `card`. */
  onWork: (board: string, card: string, web: boolean) => void;
}

/**
 * The boards of DuckBord in the side panel: the one linked to the project,
 * live, and the switch that gives them to the agents.
 */
export function DuckbordView({ projectId, onWork }: DuckbordViewProps) {
  const project = useTabs((state) => state.projects.find((item) => item.id === projectId));
  const setBoard = useTabs((state) => state.setProjectBoard);
  const setTracking = useTabs((state) => state.setBoardTracking);
  const { agents, notice, setNotice } = useDuckbord();
  const link = project?.duckbord ?? null;
  // Outside projects the user can still look at a board; it is not kept.
  const [looking, setLooking] = useState<{ board: string; web: boolean } | null>(null);
  const [web, setWeb] = useState(link?.web ?? false);
  const [webAllowed, setWebAllowed] = useState(false);
  const [state, setState] = useState<DuckbordState | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [opening, setOpening] = useState<'app' | 'web' | null>(null);

  const board = link?.board ?? looking?.board ?? null;
  const onWeb = link ? (link.web ?? false) : web;
  // Its GitHub repository says which board it has, while it has none.
  const folder = project && !link ? project.path : null;
  // An answer that arrives late is of another board, or of nobody.
  const asking = useRef(0);
  const shown = useRef('');

  const linkTo = (chosen: { id: string; name: string }) =>
    project &&
    setBoard(project.id, {
      board: chosen.id,
      name: chosen.name,
      ...(onWeb ? { web: true } : {}),
    });

  const read = async (start: boolean) => {
    const turn = ++asking.current;
    try {
      let gone: string | null = null;
      const now = await duckbordView(board, onWeb, start, folder).catch((error: unknown) => {
        if (!isGone(String(error))) throw error;
        // Deleted since: the list, to pick another.
        gone = duckbordProblem(String(error));
        return duckbordView(null, onWeb, start, folder);
      });
      if (turn !== asking.current) return;
      setProblem(gone);
      const ours = now?.boards.find((item) => item.id === now.ours);
      if (project && folder && ours && !isUnlinked(project.id)) {
        linkTo(ours);
        setNotice(
          `${project.name} quedó enlazado a «${ours.name}»: tienen el mismo repositorio de GitHub.`,
        );
      }
      // The same as before draws nothing again.
      const text = JSON.stringify(now);
      if (text !== shown.current) {
        shown.current = text;
        setState(now);
      }
    } catch (error) {
      if (turn === asking.current) setProblem(duckbordProblem(String(error)));
    }
  };

  useEffect(() => {
    void duckbordWeb().then(setWebAllowed, () => undefined);
  }, []);

  useEffect(() => {
    let timer = 0;
    let gone = false;
    // One question at a time: DuckBord may be waiting for the user.
    const again = async () => {
      if (!document.hidden) await read(false);
      if (!gone) timer = window.setTimeout(() => void again(), READ_EVERY_MS);
    };
    void again();
    return () => {
      gone = true;
      // eslint-disable-next-line react-hooks/exhaustive-deps -- a counter, not a node: the last value is the one wanted
      asking.current++;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `read` only depends on these two
  }, [board, onWeb]);

  const connect = async () => {
    setConnecting(true);
    await read(true);
    setConnecting(false);
  };

  const choose = (id: string) => {
    const chosen = state?.boards.find((item) => item.id === id);
    if (!project) return setLooking(chosen ? { board: chosen.id, web: onWeb } : null);
    setUnlinked(project.id, !chosen);
    if (chosen) linkTo(chosen);
    else setBoard(project.id, null);
  };

  const open = (where: 'app' | 'web') => {
    setOpening(where);
    duckbordShow(board, where === 'web', project?.path ?? null)
      .then(() => setProblem(null))
      .catch((error: unknown) => setProblem(duckbordProblem(String(error))))
      .finally(() => setOpening(null));
  };

  const current = state?.board ?? null;
  return (
    <div className="flex min-h-0 flex-1 flex-col text-sm">
      <Switches
        webAllowed={webAllowed}
        onWebAllowed={(on) => {
          setWebAllowed(on);
          if (!on) setWeb(false);
        }}
      />
      {notice && (
        <div role="status" className="shrink-0 border-b border-fg/10 px-3 py-2 text-xs">
          {notice}{' '}
          <button
            type="button"
            onClick={() => setNotice(null)}
            className={`underline ${focusRing}`}
          >
            Entendido
          </button>
        </div>
      )}

      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-fg/10 px-3 py-2">
        <label className="flex min-w-0 flex-1 items-center gap-2">
          <span className="shrink-0 text-xs text-fg/60">
            {project ? `Tablero de ${project.name}` : 'Tablero'}
          </span>
          <select
            value={board ?? ''}
            disabled={!state}
            onChange={(event) => choose(event.target.value)}
            className="h-7 min-w-0 flex-1 rounded border border-fg/15 bg-bg px-2 text-sm text-fg outline-none focus:border-accent disabled:opacity-60"
          >
            <option value="">{project ? 'Sin enlazar' : 'Elige un tablero'}</option>
            {/* Its name while DuckBord is closed, or when it is not there any more. */}
            {link && !state?.boards.some((item) => item.id === link.board) && (
              <option value={link.board}>{link.name || 'Tablero enlazado'}</option>
            )}
            {state?.boards.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        {webAllowed && !link && (
          <button type="button" className={button} onClick={() => setWeb(!web)}>
            {web ? 'Ver los de la app' : 'Ver los de la web'}
          </button>
        )}
        <div role="group" aria-label="Abrir DuckBord" className="flex w-full items-center gap-2">
          <span className="min-w-0 flex-1 text-xs text-fg/60">Abrir DuckBord en</span>
          {(['app', 'web'] as const).map((where) => (
            <button
              key={where}
              type="button"
              className={button}
              disabled={opening !== null}
              title="Se abre en el tablero de este proyecto. Si no tiene, en la pantalla principal."
              onClick={() => open(where)}
            >
              {opening === where ? 'Abriendo…' : where === 'app' ? 'Escritorio' : 'Web'}
            </button>
          ))}
        </div>
        {project && link && (
          <Switch
            label="Mantener el tablero al día"
            about={
              agents
                ? 'Desde su próxima sesión, los agentes de este proyecto ponen en curso la tarjeta de su tarea y, al terminar, la comentan y la pasan a revisión.'
                : 'Lo hacen los agentes de este proyecto. Enciende antes «Agentes y otras terminales».'
            }
            on={link.track ?? false}
            disabled={!agents && !link.track}
            onChange={() => setTracking(project.id, !link.track)}
          />
        )}
      </div>

      {problem && (
        <p role="alert" className="shrink-0 border-b border-fg/10 px-3 py-2 text-xs select-text">
          {problem}
        </p>
      )}

      {!state ? (
        <div className="grid flex-1 place-items-center p-6 text-center text-fg/60">
          <div className="max-w-[44ch] space-y-3">
            <p>{onWeb ? 'DuckBord no está abierto en tu navegador.' : 'DuckBord está cerrado.'}</p>
            <button
              type="button"
              disabled={connecting}
              onClick={() => void connect()}
              className={`rounded border border-fg/20 px-4 py-2 hover:bg-fg/10 hover:text-fg disabled:opacity-50 ${focusRing}`}
            >
              {connecting ? 'Conectando…' : 'Conectar'}
            </button>
            {!onWeb && <p className="text-xs">Se inicia sin ventana y se cierra solo.</p>}
          </div>
        </div>
      ) : current ? (
        <div className="min-h-0 flex-1 overflow-y-auto pb-3">
          {current.columns.map((column, index) => (
            <Column
              key={index}
              column={column}
              onWork={project && link ? (card) => onWork(link.board, card, onWeb) : null}
            />
          ))}
        </div>
      ) : (
        <p className="p-6 text-center text-fg/60">
          {project
            ? 'Enlaza un tablero: los agentes de este proyecto sabrán que es el suyo, en esta terminal y en cualquier otra.'
            : 'Elige un tablero para verlo aquí. Para enlazarlo, abre antes un proyecto.'}
        </p>
      )}
    </div>
  );
}

/** What agents and other terminals may use. */
function Switches({
  webAllowed,
  onWebAllowed,
}: {
  webAllowed: boolean;
  onWebAllowed: (on: boolean) => void;
}) {
  const { agents, setAgents } = useDuckbord();
  const [busy, setBusy] = useState<'agents' | 'web' | null>(null);
  const [reports, setReports] = useState<AgentReport[]>([]);

  const change = (which: 'agents' | 'web', run: () => Promise<AgentReport[]>) => {
    setBusy(which);
    run()
      .then(setReports)
      .catch((error: unknown) =>
        setReports([{ agent: 'DuckBord', done: false, note: String(error) }]),
      )
      .finally(() => setBusy(null));
  };

  return (
    <div className="shrink-0 space-y-2 border-b border-fg/10 px-3 py-2">
      <Switch
        label="Agentes y otras terminales"
        about="Claude Code, Codex, Gemini CLI, OpenCode y Copilot CLI usan tus tableros, y el comando «duckbord» funciona en cualquier terminal. Eliminar un tablero siempre te lo pregunta DuckBord, con una copia hecha antes."
        on={agents}
        disabled={busy !== null}
        onChange={() =>
          change('agents', async () => {
            const done = await duckbordAgentsSet(!agents);
            setAgents(!agents);
            return done;
          })
        }
      />
      <Switch
        label="También los tableros de la web"
        about={
          busy === 'web' && !webAllowed
            ? 'Acepta en la página de DuckBord que se abrió en tu navegador.'
            : 'Los que guarda DuckBord en tu navegador. Tiene que estar abierto.'
        }
        on={webAllowed}
        disabled={busy !== null}
        onChange={() =>
          change('web', async () => {
            await duckbordWebSet(!webAllowed);
            onWebAllowed(!webAllowed);
            return [];
          })
        }
      />
      {reports.length > 0 && (
        <ul role="status" className="space-y-1 text-xs select-text">
          {reports.map((report) => (
            <li key={report.agent} className={report.done ? 'text-fg/80' : 'text-fg'}>
              {report.done ? '✓' : '!'} <b className="font-semibold">{report.agent}</b>:{' '}
              {report.note}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Switch(props: {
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

function Column({
  column,
  onWork,
}: {
  column: BoardColumn;
  onWork: ((card: string) => void) | null;
}) {
  const full = column.limit !== null && column.count > column.limit;
  const more = column.count - column.cards.length;
  return (
    <section aria-label={column.title}>
      <h3 className="sticky top-0 z-10 flex items-center gap-2 bg-bg px-3 py-1.5 text-xs font-semibold">
        <span className="min-w-0 flex-1 truncate">{column.title}</span>
        <span className={full ? 'text-accent' : 'text-fg/50'}>
          {column.count}
          {column.limit !== null && ` de ${column.limit}`}
        </span>
      </h3>
      <ul>
        {column.cards.map((card) => (
          <Card key={card.id} card={card} onWork={onWork} />
        ))}
      </ul>
      {more > 0 && <p className="px-3 py-1 text-xs text-fg/50">y {more} más</p>}
    </section>
  );
}

function Card({ card, onWork }: { card: BoardCard; onWork: ((card: string) => void) | null }) {
  const about = [
    card.labels.map((label) => label.name).join(', '),
    card.due && `${card.late ? 'venció el' : 'para el'} ${card.due}`,
  ].filter(Boolean);
  return (
    <li className="group flex items-start gap-2 px-3 py-1 hover:bg-fg/5">
      <span className="w-9 shrink-0 pt-px text-right text-xs text-fg/45">
        {card.number !== null && `#${card.number}`}
      </span>
      <span className="min-w-0 flex-1 select-text">
        {card.title}
        {about.length > 0 && (
          <span className={`block text-xs ${card.late ? 'text-accent' : 'text-fg/50'}`}>
            {about.join(' · ')}
          </span>
        )}
      </span>
      {onWork && (
        <button
          type="button"
          title="Abre una terminal con tu agente y esta tarjeta. Tú pulsas Enter."
          aria-label={`Trabajar en ${card.title}`}
          onClick={() => onWork(card.number !== null ? String(card.number) : card.id)}
          className={`${button} opacity-0 group-hover:opacity-100 focus-visible:opacity-100`}
        >
          Trabajar
        </button>
      )}
    </li>
  );
}
