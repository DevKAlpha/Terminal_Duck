import { useEffect, useRef, useState } from 'react';
import { skynnetCloseTab, skynnetStopAgent, skynnetWatch, type SkynnetTab } from '../ipc';
import { doingText, readFrame, useSkynnet, type Frame, type PointerAt } from '../stores/skynnet';
import { tabTitle } from '../stores/sidePanel';
import { ActivityList } from './ActivityList';
import { PixelIcon } from './PixelIcon';
import { POINTER } from '../stores/pixelIcons';
import { dotsPath } from '../stores/banner';
import { tr } from '../i18n';

/** The size of a page before its first frame says it. */
const PAGE = { width: 1280, height: 800 };

const focusRing =
  'outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent';

/**
 * The browser agents drive in the background: what the page of an agent
 * looks like now, its pointer, and a way to stop it. The page is only
 * looked at: the agent has the keyboard and the mouse of its own browser,
 * and the user keeps theirs. Below, what every agent and terminal does.
 */
export function SkynnetView({ covered }: { covered: boolean }) {
  const tabs = useSkynnet((state) => state.tabs);
  const shown = useSkynnet((state) => state.shown);
  const pick = useSkynnet((state) => state.pick);
  const pointer = useSkynnet((state) => (shown === null ? undefined : state.pointers[shown]));
  const tab = tabs.find((each) => each.id === shown);

  if (!tab) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <p className="shrink-0 border-b border-fg/10 px-6 py-10 text-center text-sm text-fg/60">
          {tr(
            'Ningún agente navega ahora. Cuando uno lo haga, aquí ves su página en vivo.',
            'No agent browses now. When one does, you see its page here, live.',
          )}
        </p>
        <ActivityList />
      </div>
    );
  }

  // The pages of agents that ended wait at the end, until they close.
  const listed = [...tabs].sort((a, b) => Number(a.agent.left) - Number(b.agent.left));
  const doing = doingText(tab.doing);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {tabs.length > 1 && (
        <div
          role="group"
          aria-label={tr('Páginas de los agentes', 'Pages of the agents')}
          className="flex shrink-0 gap-1 overflow-x-auto border-b border-fg/10 p-1"
        >
          {listed.map((each) => (
            <button
              key={each.id}
              type="button"
              aria-pressed={each.id === tab.id}
              onClick={() => pick(each.id)}
              title={`${each.agent.name} · ${tabTitle(each)}`}
              className={`flex max-w-40 min-w-0 shrink-0 items-center gap-1.5 rounded px-2 py-0.5 text-xs ${
                each.id === tab.id ? 'bg-fg/15 text-fg' : 'text-fg/60 hover:bg-fg/10'
              } ${focusRing}`}
            >
              <AgentDot tab={each} />
              <span className="truncate">{tabTitle(each)}</span>
            </button>
          ))}
        </div>
      )}
      <div className="flex shrink-0 items-center gap-2 border-b border-fg/10 px-3 py-1.5 text-xs">
        <AgentDot tab={tab} />
        <span role="status" className="min-w-0 flex-1 truncate">
          {tab.agent.left ? (
            tr(
              `${tab.agent.name} terminó. Esta página se cierra sola.`,
              `${tab.agent.name} finished. This page closes on its own.`,
            )
          ) : tab.stopped ? (
            tr(`Detuviste a ${tab.agent.name}.`, `You stopped ${tab.agent.name}.`)
          ) : (
            <>
              <b className="font-semibold">{tab.agent.name}</b>
              {/* Still because the agent thinks or waits, not because the view stopped. */}
              {!tab.busy && <> · {tr('en espera', 'idle')}</>}
              {doing && (
                <> · {tab.busy ? doing : tr(`último paso: ${doing}`, `last step: ${doing}`)}</>
              )}
            </>
          )}
        </span>
        {!tab.agent.left && (
          <button
            type="button"
            onClick={() => void skynnetStopAgent(tab.id, !tab.stopped)}
            className={`shrink-0 rounded border border-fg/20 px-2 py-0.5 hover:bg-fg/10 ${focusRing}`}
          >
            {tab.stopped ? tr('Dejar que siga', 'Let it go on') : tr('Detener', 'Stop')}
          </button>
        )}
        <button
          type="button"
          aria-label={tr('Cerrar esta página', 'Close this page')}
          title={tr('Cerrar esta página', 'Close this page')}
          onClick={() => void skynnetCloseTab(tab.id)}
          className={`grid size-5 shrink-0 place-items-center rounded text-fg/50 hover:bg-fg/15 hover:text-fg ${focusRing}`}
        >
          <PixelIcon name="close" size={0.9} />
        </button>
      </div>
      <div
        title={tab.url}
        className="shrink-0 truncate border-b border-fg/10 px-3 py-1 text-xs text-fg/60 select-text"
      >
        {tab.url}
      </div>
      <Screen key={tab.id} tab={tab} pointer={pointer} covered={covered} />
      <ActivityList />
    </div>
  );
}

/** The colour of an agent; hollow when it no longer works. */
function AgentDot({ tab }: { tab: SkynnetTab }) {
  return (
    <span
      aria-hidden="true"
      className={`size-2 shrink-0 rounded-full border ${tab.busy ? 'motion-safe:animate-pulse' : ''}`}
      style={{
        borderColor: tab.agent.colour,
        backgroundColor: tab.stopped || tab.agent.left ? 'transparent' : tab.agent.colour,
      }}
    />
  );
}

/** The page as it is now. Its frames are only made while this is on screen. */
function Screen(props: { tab: SkynnetTab; pointer: PointerAt | undefined; covered: boolean }) {
  const { tab, pointer, covered } = props;
  const canvas = useRef<HTMLCanvasElement>(null);
  const [page, setPage] = useState(PAGE);
  const visible = useVisible();

  useEffect(() => {
    if (covered || !visible) return;
    let live = true;
    let drawing = false;
    let next: Frame | null = null;
    // One at a time: of the frames that come meanwhile, only the last counts.
    const draw = async () => {
      if (drawing) return;
      drawing = true;
      while (live && next) {
        const { jpeg, width, height } = next;
        next = null;
        try {
          const picture = await createImageBitmap(new Blob([jpeg], { type: 'image/jpeg' }));
          const paper = canvas.current;
          if (live && paper) {
            if (paper.width !== picture.width) paper.width = picture.width;
            if (paper.height !== picture.height) paper.height = picture.height;
            paper.getContext('2d')?.drawImage(picture, 0, 0);
            setPage((now) =>
              now.width === width && now.height === height ? now : { width, height },
            );
          }
          picture.close();
        } catch {
          // A picture cut short: the next one is drawn.
        }
      }
      drawing = false;
    };
    const unwatch = skynnetWatch(tab.id, (bytes) => {
      const frame = readFrame(bytes);
      if (!live || frame?.tab !== tab.id) return;
      next = frame;
      void draw();
    });
    return () => {
      live = false;
      unwatch();
    };
  }, [tab.id, covered, visible]);

  const { width, height } = page;
  return (
    <div
      // As wide as the panel, and never all of its height: the activity is below.
      className="flex max-h-[60vh] shrink-0 justify-center overflow-hidden border-b border-fg/10 bg-fg/10"
      style={{ containerType: 'size', aspectRatio: `${width} / ${height}` }}
    >
      <div
        className="relative h-fit overflow-hidden"
        style={{
          aspectRatio: `${width} / ${height}`,
          width: `min(100cqw, calc(100cqh * ${width / height}))`,
        }}
      >
        <canvas
          ref={canvas}
          role="img"
          aria-label={tr(`Página: ${tabTitle(tab)}`, `Page: ${tabTitle(tab)}`)}
          className={`block size-full bg-white ${tab.stopped ? 'opacity-60' : ''}`}
        />
        {pointer && (
          <AgentPointer
            name={tab.agent.name}
            colour={tab.agent.colour}
            left={(pointer.x / width) * 100}
            top={(pointer.y / height) * 100}
            clicks={pointer.clicks}
            ms={pointer.ms}
          />
        )}
      </div>
    </div>
  );
}

/** Whether the window can be seen at all: minimised, nobody looks. */
function useVisible(): boolean {
  const [visible, setVisible] = useState(() => !document.hidden);
  useEffect(() => {
    const look = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', look);
    return () => document.removeEventListener('visibilitychange', look);
  }, []);
  return visible;
}

/** The pointer of the agent, drawn over the page and never in it. */
function AgentPointer(props: {
  name: string;
  colour: string;
  /** Where it points, in hundredths of the page. */
  left: number;
  top: number;
  clicks: number;
  /** How long it takes to get there. */
  ms: number;
}) {
  return (
    <div
      aria-hidden="true"
      // As large as the page, so that hundredths of it are hundredths of the
      // page: moved by its transform, it glides however busy the panel is.
      className="pointer-events-none absolute inset-0 transition-transform ease-[cubic-bezier(0.65,0,0.35,1)] will-change-transform motion-reduce:transition-none"
      style={{
        transform: `translate(${props.left}%, ${props.top}%)`,
        transitionDuration: `${props.ms}ms`,
      }}
    >
      {props.clicks > 0 && (
        <span
          // Another click, another ring.
          key={props.clicks}
          className="absolute -top-3.5 -left-3.5 size-7 animate-[skynnet-click_450ms_ease-out_both] rounded-full border-3"
          style={{ borderColor: props.colour }}
        />
      )}
      <svg
        // It goes in as it presses, around its tip. Dot by dot, like the
        // icons of the app: two pixels of the page each.
        key={`press ${props.clicks}`}
        width={POINTER[0]!.length * 2}
        height={POINTER.length * 2}
        viewBox={`0 0 ${POINTER[0]!.length} ${POINTER.length}`}
        shapeRendering="crispEdges"
        className={`absolute top-0 left-0 origin-[1px_1px] drop-shadow ${
          props.clicks > 0 ? 'motion-safe:animate-[skynnet-press_180ms_ease-out]' : ''
        }`}
      >
        <path d={dotsPath(POINTER, 'W')} fill="#fff" />
        <path d={dotsPath(POINTER, 'C')} fill={props.colour} />
      </svg>
      <span
        className="absolute top-4 left-4 rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-white shadow"
        style={{ backgroundColor: props.colour }}
      >
        {props.name}
      </span>
    </div>
  );
}
