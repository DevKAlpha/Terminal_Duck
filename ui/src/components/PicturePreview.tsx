import { useEffect, useState } from 'react';
import { imageType } from '../stores/theme';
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
  /** The pictures just pasted or dropped, as paths. */
  paths: string[];
  /** Where they went: attached to an agent, or written as paths. */
  note: string;
  load: Load;
  onClose: () => void;
}

/**
 * The pictures just pasted into the terminal, as real thumbnails, so the
 * user sees what went in. It sits over the bottom right of the terminal and
 * goes with the next command, or with its button.
 */
export function PastedPictures({ paths, note, load, onClose }: PastedPicturesProps) {
  return (
    <figure
      aria-label={note}
      className="absolute right-3 bottom-16 z-10 flex max-w-[60%] flex-col gap-1.5 rounded-lg border border-fg/20 bg-bg/95 p-2 text-xs shadow-lg"
    >
      <div className="flex flex-wrap gap-2">
        {paths.slice(0, 4).map((path) => (
          <Thumbnail key={path} path={path} load={load} size={112} />
        ))}
      </div>
      <figcaption className="flex items-center gap-2 text-fg/70">
        <span className="min-w-0 flex-1 truncate" title={paths.map(nameOf).join(', ')}>
          {note}: {paths.map(nameOf).join(', ')}
        </span>
        <button
          type="button"
          aria-label={tr('Cerrar la vista previa', 'Close the preview')}
          // Keeps the keyboard in the terminal.
          onMouseDown={(event) => event.preventDefault()}
          onClick={onClose}
          className="shrink-0 rounded px-1 leading-none text-fg/60 outline-none hover:bg-fg/10 hover:text-fg focus-visible:ring-2 focus-visible:ring-accent"
        >
          ×
        </button>
      </figcaption>
    </figure>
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
