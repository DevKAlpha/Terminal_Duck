import { useCallback, useEffect, useRef, useState } from 'react';
import {
  MAX_PASTED,
  PASTED_LEAVE_MS,
  duePasted,
  nextDue,
  type Pasted,
} from '../stores/pastedStack';
import { imageType } from '../stores/theme';
import { PixelIcon } from './PixelIcon';
import { tr } from '../i18n';

/** Reads the bytes of a picture named in the terminal (see `imagePreview`). */
type Load = (path: string) => Promise<ArrayBuffer>;

/** The file name at the end of a path, without the quotes a shell needs. */
function nameOf(path: string): string {
  const plain = path.replace(/^["']|["']$/g, '');
  return plain.slice(Math.max(plain.lastIndexOf('/'), plain.lastIndexOf('\\')) + 1);
}

interface ThumbnailProps {
  path: string;
  load: Load;
  /** Largest side of the picture, in pixels. */
  size: number;
}

/**
 * The real picture at `path`, made small. Nothing is drawn while it loads,
 * or when it cannot be read: a thumbnail is a help, not a message.
 */
function Thumbnail({ path, load, size }: ThumbnailProps) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let current: string | null = null;
    let gone = false;
    load(path)
      .then((bytes) => {
        if (gone) return;
        current = URL.createObjectURL(new Blob([bytes], { type: imageType(nameOf(path)) }));
        setUrl(current);
      })
      .catch(() => {});
    return () => {
      gone = true;
      // The picture may be large: its memory goes with the thumbnail.
      if (current) URL.revokeObjectURL(current);
    };
  }, [path, load]);

  if (!url) return null;
  return (
    <img
      src={url}
      alt=""
      className="block rounded object-contain"
      style={{ maxWidth: size, maxHeight: size }}
    />
  );
}

interface PastedPicturesProps {
  /** The pile of pastes, the newest first (see stores/pastedStack). */
  items: Pasted[];
  load: Load;
  /** Takes cards off the pile: their time was up, or the user closed them. */
  onRemove: (ids: number[]) => void;
  /** The pointer left the pile: the cards get their whole time again. */
  onRestart: () => void;
  /** A card was closed by the user: the keyboard goes back to the terminal. */
  onClosed: () => void;
}

const closeButton =
  'shrink-0 rounded px-1 leading-none text-fg/60 outline-none hover:bg-fg/10 hover:text-fg focus-visible:ring-2 focus-visible:ring-accent';

/**
 * The pictures just pasted into the terminal, as real thumbnails, so the
 * user sees what went in. It sits over the bottom right of the terminal.
 * Each paste is a card; several pile up like a deck, the newest in front,
 * and open into a column under the pointer. Each card goes on its own
 * after a few seconds (not while the pointer is on the pile), with the next
 * command, or with its ×; «Close all» takes them all.
 */
export function PastedPictures({
  items,
  load,
  onRemove,
  onRestart,
  onClosed,
}: PastedPicturesProps) {
  const [held, setHeld] = useState(false);
  const [leaving, setLeaving] = useState<number[]>([]);
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach((timer) => window.clearTimeout(timer)), []);

  /** Cards leave with a short slide, then are taken off the pile. */
  const leave = useCallback(
    (ids: number[]) => {
      if (ids.length === 0) return;
      setLeaving((before) => [...before, ...ids]);
      timers.current.push(window.setTimeout(() => onRemove(ids), PASTED_LEAVE_MS));
    },
    [onRemove],
  );

  // The next card whose time is up goes, unless the pointer is on the pile.
  useEffect(() => {
    if (held) return;
    const waiting = items.filter((item) => !leaving.includes(item.id));
    const due = nextDue(waiting);
    if (due === null) return;
    const timer = window.setTimeout(
      () => leave(duePasted(waiting, Date.now())),
      Math.max(0, due - Date.now()),
    );
    return () => window.clearTimeout(timer);
  }, [items, held, leaving, leave]);

  if (items.length === 0) return null;
  const open = held && items.length > 1;
  // Oldest at the top, the newest at the bottom, in front.
  const ordered = [...items].reverse();
  const size = items.length > 1 ? 72 : 112;
  const card = (item: Pasted, behind: number) => {
    const names = item.paths.map(nameOf).join(', ');
    const gone = leaving.includes(item.id);
    return (
      <figure
        key={item.id}
        aria-label={item.note}
        style={
          behind > 0
            ? {
                transform: `translateY(${-behind * 9}px) scale(${1 - behind * 0.05})`,
                zIndex: MAX_PASTED - behind,
              }
            : { zIndex: MAX_PASTED }
        }
        className={`flex origin-top flex-col gap-1.5 rounded-lg border border-fg/20 bg-bg p-2 shadow-lg transition-[transform,opacity] duration-300 starting:opacity-0 motion-safe:starting:translate-y-2 ${
          behind > 0 ? 'absolute inset-0 overflow-hidden' : 'relative'
        } ${gone ? 'opacity-0 motion-safe:translate-x-8' : ''}`}
      >
        <div className="flex flex-wrap gap-2">
          {item.paths.slice(0, 4).map((path) => (
            <Thumbnail key={path} path={path} load={load} size={size} />
          ))}
        </div>
        <figcaption className="flex items-center gap-2 text-fg/70">
          <span className="min-w-0 flex-1 truncate" title={names}>
            {item.note}: {names}
          </span>
          <button
            type="button"
            aria-label={tr('Cerrar la vista previa', 'Close the preview')}
            // Keeps the keyboard in the terminal.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              leave([item.id]);
              onClosed();
            }}
            className={closeButton}
          >
            <PixelIcon name="close" size={0.9} />
          </button>
        </figcaption>
      </figure>
    );
  };

  return (
    <div
      role="group"
      aria-label={tr('Imágenes pegadas', 'Pasted pictures')}
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => {
        setHeld(false);
        onRestart();
      }}
      className="absolute right-3 bottom-16 z-10 flex max-h-[70%] max-w-[60%] flex-col items-stretch gap-1.5 text-xs"
    >
      {items.length > 1 && (
        <div className="flex items-center justify-end gap-2 self-end rounded-md bg-bg/90 px-2 py-0.5 text-fg/70 shadow">
          <span>{tr(`${items.length} imágenes pegadas`, `${items.length} pasted pictures`)}</span>
          <button
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              leave(items.map((item) => item.id));
              onClosed();
            }}
            className={`${closeButton} underline`}
          >
            {tr('Cerrar todas', 'Close all')}
          </button>
        </div>
      )}
      {open ? (
        // Open: every card in a column, the newest at the bottom.
        <div className="flex min-h-0 flex-col gap-1.5 overflow-y-auto">
          {ordered.map((item) => card(item, 0))}
        </div>
      ) : (
        // A pile: the newest in front, the others peeking out above it,
        // in room of their own so they never cover the line above.
        <div className="relative" style={{ marginTop: (ordered.length - 1) * 9 }}>
          {ordered.map((item, index) => card(item, ordered.length - 1 - index))}
        </div>
      )}
    </div>
  );
}

interface HoveredPictureProps {
  path: string;
  /** Where the pointer is, in window pixels. */
  x: number;
  y: number;
  load: Load;
}

/** The picture an image path under the pointer names, next to the pointer. */
export function HoveredPicture({ path, x, y, load }: HoveredPictureProps) {
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed z-30 rounded-lg border border-fg/20 bg-bg/95 p-1.5 shadow-lg"
      style={{
        left: Math.min(x + 16, window.innerWidth - 200),
        top: Math.max(8, y - 176),
      }}
    >
      <Thumbnail path={path} load={load} size={160} />
    </div>
  );
}
