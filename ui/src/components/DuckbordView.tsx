import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  duckbordAgentsSet,
  duckbordPageAt,
  duckbordShow,
  duckbordView,
  duckbordWeb,
  duckbordWebSet,
  onDuckbordPage,
  type AgentReport,
  type BoardCard,
  type BoardColumn,
  type DuckbordState,
} from '../ipc';
import { tr } from '../i18n';
import {
  duckbordProblem,
  isGone,
  isUnlinked,
  keepLastBoard,
  keepUsed,
  lastBoard,
  setUnlinked,
  useDuckbord,
} from '../stores/duckbord';
import { placeDuckbordPage } from '../stores/duckbordPage';
import { useTabs } from '../stores/tabs';

/** How often the board on screen is read again: changes of the agents show at once. */
const READ_EVERY_MS = 2000;
/** With DuckBord itself on screen only the names in the bar are read here. */
const READ_NAMES_EVERY_MS = 10_000;
/** How often the page is asked which board the user opened in it. */
const FOLLOW_EVERY_MS = 1000;

const focusRing =
  'outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent';
const button = `shrink-0 rounded border border-fg/20 px-2 py-1 text-xs hover:bg-fg/10 disabled:opacity-50 ${focusRing}`;

interface DuckbordViewProps {
  /** The project of the terminal in front, or `null` outside projects. */
  projectId: string | null;
  /** On Windows DuckBord itself is shown; elsewhere, the list of cards. */
  windows: boolean;
  /** Something of the app is over the panel, and the page would be over it. */
  covered: boolean;
  /** Opens a terminal of the project with its agent ready to work on `card`. */
  onWork: (board: string, card: string, web: boolean) => void;
}

/**
 * DuckBord in the side panel, at the board linked to the project: the app
 * itself, or only its cards in a list. And the switches of the agents.
 */
export function DuckbordView({ projectId, windows, covered, onWork }: DuckbordViewProps) {
  const project = useTabs((state) => state.projects.find((item) => item.id === projectId));
  const setBoard = useTabs((state) => state.setProjectBoard);
  const setTracking = useTabs((state) => state.setBoardTracking);
  const { agents, look, notice, setLook, setNotice } = useDuckbord();
  const link = project?.duckbord ?? null;
  // Outside projects the user looks at any board: the last one, to start with.
  const [looking, setLooking] = useState<string | null>(lastBoard);
  const [web, setWeb] = useState(link?.web ?? false);
  const [webAllowed, setWebAllowed] = useState(false);
  const [state, setState] = useState<DuckbordState | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  // Shown, DuckBord starts by itself. Not the one of the web: that would open
  // the browser of the user.
  const [connecting, setConnecting] = useState(!web);
  const starts = useRef(false);
  const [opening, setOpening] = useState<'app' | 'web' | null>(null);
  // Out of the way once the agents have the boards.
  const [settings, setSettings] = useState(!agents);
  /** Why DuckBord did not give its page; the list is shown meanwhile. */
  const [refused, setRefused] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  const board = link?.board ?? looking;
  const onWeb = link ? (link.web ?? false) : web;
  // The boards of the browser are in the browser: here, only their cards.
  const canShowPage = windows && !onWeb;
  const showsPage = canShowPage && look === 'page' && refused === null;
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

  const lookAt = (id: string | null) => {
    setLooking(id);
    if (!onWeb) keepLastBoard(id);
  };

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
      // Closed says nothing new: why it could not start is still the reason.
      if (now) {
        setProblem(gone);
        if (gone && !project) lookAt(null);
      }
      const ours = now?.boards.find((item) => item.id === now.ours);
      if (project && folder && ours && !isUnlinked(project.id)) {
        linkTo(ours);
        setNotice(
          tr(
            `${project.name} quedó enlazado a «${ours.name}»: tienen el mismo repositorio de GitHub.`,
            `${project.name} is now linked to «${ours.name}»: they have the same GitHub repository.`,
          ),
        );
      }
      // The same as before draws nothing again.
      const text = JSON.stringify(now);
      if (text !== shown.current) {
        shown.current = text;
        setState(now);
        if (now && !onWeb) keepUsed();
      }
    } catch (error) {
      if (turn === asking.current) setProblem(duckbordProblem(String(error)));
    }
  };

  useEffect(() => {
    void duckbordWeb().then(setWebAllowed, () => undefined);
  }, []);

  useEffect(() => {
    starts.current = !onWeb;
  }, [onWeb]);

  useEffect(() => {
    let timer = 0;
    let gone = false;
    // One question at a time: DuckBord may be waiting for the user.
    const again = async () => {
      if (document.hidden) {
        // Nobody asks it for anything meanwhile, and it closes by itself.
        starts.current = !onWeb;
      } else {
        await read(starts.current);
        // Once: closed while it is on screen, it was the user who closed it.
        if (!gone) {
          starts.current = false;
          setConnecting(false);
        }
      }
      const quiet = showsPage && shown.current !== 'null';
      if (!gone)
        timer = window.setTimeout(() => void again(), quiet ? READ_NAMES_EVERY_MS : READ_EVERY_MS);
    };
    void again();
    return () => {
      gone = true;
      // eslint-disable-next-line react-hooks/exhaustive-deps -- a counter, not a node: the last value is the one wanted
      asking.current++;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `read` only depends on the first two
  }, [board, onWeb, showsPage]);

  useEffect(() => {
    const stop = onDuckbordPage((news) => {
      if (news === 'closed') {
        asking.current++;
        shown.current = 'null';
        setState(null);
      } else if ('refused' in news) setRefused(duckbordProblem(news.refused));
      else setSaved(news.saved);
    });
    return () => void stop.then((unlisten) => unlisten());
  }, []);

  // Outside projects, the board the user opens in the page itself is the one
  // to go back to. Once the page is where it was sent, and not before.
  const follows =
    !project && showsPage && !covered && state !== null && (state.board?.id ?? null) === board;
  useEffect(() => {
    if (!follows) return;
    let gone = false;
    const timer = window.setInterval(() => {
      void duckbordPageAt()
        .then((at) => {
          if (gone || !at || at.board === board) return;
          // One the list does not have yet waits for the next reading.
          if (at.board === null || state?.boards.some((item) => item.id === at.board))
            lookAt(at.board);
        })
        .catch(() => undefined);
    }, FOLLOW_EVERY_MS);
    return () => {
      gone = true;
      window.clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `lookAt` only depends on the project
  }, [follows, board, state]);

  const connect = async () => {
    setConnecting(true);
    await read(true);
    setConnecting(false);
  };

  const choose = (id: string) => {
    const chosen = state?.boards.find((item) => item.id === id);
    if (!project) return lookAt(chosen?.id ?? null);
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
      <div className="flex shrink-0 items-center gap-2 border-b border-fg/10 px-3 py-1.5">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <select
            aria-label={
              project
                ? tr(`Tablero de ${project.name}`, `Board of ${project.name}`)
                : tr('Tablero', 'Board')
            }
            title={
              project ? tr(`Tablero de ${project.name}`, `Board of ${project.name}`) : undefined
            }
            value={board ?? ''}
            disabled={!state}
            onChange={(event) => choose(event.target.value)}
            className="h-7 min-w-0 flex-1 rounded border border-fg/15 bg-bg px-2 text-sm text-fg outline-none focus:border-accent disabled:opacity-60"
          >
            <option value="">
              {project ? tr('Sin enlazar', 'Not linked') : tr('Elige un tablero', 'Pick a board')}
            </option>
            {/* Its name while DuckBord is closed, or when it is not there any more. */}
            {link && !state?.boards.some((item) => item.id === link.board) && (
              <option value={link.board}>
                {link.name || tr('Tablero enlazado', 'Linked board')}
              </option>
            )}
            {state?.boards.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </div>
        {canShowPage && (
          <div role="group" aria-label={tr('Cómo se ve', 'How it looks')} className="flex shrink-0">
            {(['page', 'list'] as const).map((each) => {
              const on = (each === 'page') === showsPage;
              return (
                <button
                  key={each}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    setRefused(null);
                    setLook(each);
                  }}
                  className={`h-7 border border-fg/15 px-2 text-xs first:rounded-l last:-ml-px last:rounded-r ${
                    on ? 'bg-fg/15 text-fg' : 'text-fg/60 hover:bg-fg/10'
                  } ${focusRing}`}
                >
                  {each === 'page' ? tr('Tablero', 'Board') : tr('Lista', 'List')}
                </button>
              );
            })}
          </div>
        )}
        <button
          type="button"
          aria-expanded={settings}
          onClick={() => setSettings(!settings)}
          className={`h-7 shrink-0 rounded border border-fg/15 px-2 text-xs ${
            settings ? 'bg-fg/15 text-fg' : 'text-fg/60 hover:bg-fg/10'
          } ${focusRing}`}
        >
          {tr('Ajustes', 'Settings')}
        </button>
      </div>

      <div
        hidden={!settings}
        className="max-h-[60%] shrink-0 space-y-3 overflow-y-auto border-b border-fg/10 px-3 py-2"
      >
        <Switches
          webAllowed={webAllowed}
          onWebAllowed={(on) => {
            setWebAllowed(on);
            if (!on) setWeb(false);
          }}
        />
        {webAllowed && !link && (
          <button type="button" className={button} onClick={() => setWeb(!web)}>
            {web
              ? tr('Ver los de la app', 'See those of the app')
              : tr('Ver los de la web', 'See those of the web')}
          </button>
        )}
        <div
          role="group"
          aria-label={tr('Abrir DuckBord', 'Open DuckBord')}
          className="flex w-full items-center gap-2"
        >
          <span className="min-w-0 flex-1 text-xs text-fg/60">
            {tr('Abrir DuckBord en', 'Open DuckBord in')}
          </span>
          {(['app', 'web'] as const).map((where) => (
            <button
              key={where}
              type="button"
              className={button}
              disabled={opening !== null}
              title={tr(
                'Se abre en el tablero de este proyecto. Si no tiene, en la pantalla principal.',
                'It opens at the board of this project. Without one, at the main screen.',
              )}
              onClick={() => open(where)}
            >
              {opening === where
                ? tr('Abriendo…', 'Opening…')
                : where === 'app'
                  ? tr('Escritorio', 'Desktop')
                  : 'Web'}
            </button>
          ))}
        </div>
        {project && link && (
          <Switch
            label={tr('Mantener el tablero al día', 'Keep the board up to date')}
            about={
              agents
                ? tr(
                    'Desde su próxima sesión, los agentes de este proyecto ponen en curso la tarjeta de su tarea y, al terminar, la comentan y la pasan a revisión.',
                    'From their next session, the agents of this project put the card of their task in progress and, when they finish, comment on it and move it to review.',
                  )
                : tr(
                    'Lo hacen los agentes de este proyecto. Enciende antes «Agentes y otras terminales».',
                    'The agents of this project do it. Turn on «Agents and other terminals» first.',
                  )
            }
            on={link.track ?? false}
            disabled={!agents && !link.track}
            onChange={() => setTracking(project.id, !link.track)}
          />
        )}
      </div>

      {notice && <Notice text={notice} onClose={() => setNotice(null)} />}
      {saved && (
        <Notice
          text={tr(`Guardado en ${saved}`, `Saved in ${saved}`)}
          onClose={() => setSaved(null)}
        />
      )}
      {(problem ?? refused) && (
        <p role="alert" className="shrink-0 border-b border-fg/10 px-3 py-2 text-xs select-text">
          {problem ?? refused}
        </p>
      )}

      {!state ? (
        <div className="grid flex-1 place-items-center p-6 text-center text-fg/60">
          <div className="max-w-[44ch] space-y-3">
            <p>
              {onWeb
                ? tr(
                    'DuckBord no está abierto en tu navegador.',
                    'DuckBord is not open in your browser.',
                  )
                : connecting
                  ? tr('Conectando con DuckBord…', 'Connecting to DuckBord…')
                  : tr('DuckBord está cerrado.', 'DuckBord is closed.')}
            </p>
            {(onWeb || !connecting) && (
              <button
                type="button"
                disabled={connecting}
                onClick={() => void connect()}
                className={`rounded border border-fg/20 px-4 py-2 hover:bg-fg/10 hover:text-fg disabled:opacity-50 ${focusRing}`}
              >
                {connecting ? tr('Conectando…', 'Connecting…') : tr('Conectar', 'Connect')}
              </button>
            )}
            {!onWeb && (
              <p className="text-xs">
                {tr(
                  'Se inicia sin ventana y se cierra solo.',
                  'It starts without a window and closes by itself.',
                )}
              </p>
            )}
          </div>
        </div>
      ) : showsPage ? (
        <Page
          board={state.board?.id ?? null}
          covered={covered}
          onFail={(error) => setRefused(duckbordProblem(error))}
        />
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
            ? tr(
                'Enlaza un tablero: los agentes de este proyecto sabrán que es el suyo, en esta terminal y en cualquier otra.',
                'Link a board: the agents of this project will know it is theirs, in this terminal and in any other.',
              )
            : tr(
                'Elige un tablero para verlo aquí. Para enlazarlo, abre antes un proyecto.',
                'Pick a board to see it here. To link it, open a project first.',
              )}
        </p>
      )}
    </div>
  );
}

/** The room for DuckBord itself: a web view of its own, laid over it by the app. */
function Page(props: { board: string | null; covered: boolean; onFail: (error: string) => void }) {
  const { board, covered } = props;
  const room = useRef<HTMLDivElement>(null);
  const fail = useRef(props.onFail);
  useEffect(() => {
    fail.current = props.onFail;
  });

  useLayoutEffect(() => {
    const element = room.current;
    if (!element || covered) return;
    const place = () => {
      const { left: x, top: y, width, height } = element.getBoundingClientRect();
      void placeDuckbordPage({ board, area: { x, y, width, height } }, (error) =>
        fail.current(error),
      );
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(element);
    window.addEventListener('resize', place);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', place);
      void placeDuckbordPage(null);
    };
  }, [board, covered]);

  return (
    <div ref={room} className="grid min-h-0 flex-1 place-items-center text-xs text-fg/50">
      {tr('Abriendo DuckBord…', 'Opening DuckBord…')}
    </div>
  );
}

function Notice({ text, onClose }: { text: string; onClose: () => void }) {
  return (
    <div role="status" className="shrink-0 border-b border-fg/10 px-3 py-2 text-xs select-text">
      {text}{' '}
      <button type="button" onClick={onClose} className={`underline ${focusRing}`}>
        {tr('Entendido', 'Got it')}
      </button>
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
    <div className="space-y-2">
      <Switch
        label={tr('Agentes y otras terminales', 'Agents and other terminals')}
        about={tr(
          'Claude Code, Codex, Gemini CLI, OpenCode y Copilot CLI usan tus tableros, y el comando «duckbord» funciona en cualquier terminal. Eliminar un tablero siempre te lo pregunta DuckBord, con una copia hecha antes.',
          'Claude Code, Codex, Gemini CLI, OpenCode and Copilot CLI use your boards, and the command «duckbord» works in any terminal. DuckBord always asks you before a board is deleted, with a copy made first.',
        )}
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
        label={tr('También los tableros de la web', 'Also the boards of the web')}
        about={
          busy === 'web' && !webAllowed
            ? tr(
                'Acepta en la página de DuckBord que se abrió en tu navegador.',
                'Accept on the page of DuckBord that opened in your browser.',
              )
            : tr(
                'Los que guarda DuckBord en tu navegador. Tiene que estar abierto.',
                'The ones DuckBord keeps in your browser. It has to be open.',
              )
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
          {column.limit !== null && tr(` de ${column.limit}`, ` of ${column.limit}`)}
        </span>
      </h3>
      <ul>
        {column.cards.map((card) => (
          <Card key={card.id} card={card} onWork={onWork} />
        ))}
      </ul>
      {more > 0 && (
        <p className="px-3 py-1 text-xs text-fg/50">{tr(`y ${more} más`, `and ${more} more`)}</p>
      )}
    </section>
  );
}

function Card({ card, onWork }: { card: BoardCard; onWork: ((card: string) => void) | null }) {
  const about = [
    card.labels.map((label) => label.name).join(', '),
    card.due && `${card.late ? tr('venció el', 'was due') : tr('para el', 'due')} ${card.due}`,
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
          title={tr(
            'Abre una terminal con tu agente y esta tarjeta. Tú pulsas Enter.',
            'Opens a terminal with your agent and this card. You press Enter.',
          )}
          aria-label={tr(`Trabajar en ${card.title}`, `Work on ${card.title}`)}
          onClick={() => onWork(card.number !== null ? String(card.number) : card.id)}
          className={`${button} opacity-0 group-hover:opacity-100 focus-visible:opacity-100`}
        >
          {tr('Trabajar', 'Work')}
        </button>
      )}
    </li>
  );
}
