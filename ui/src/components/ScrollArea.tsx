import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type HTMLAttributes,
  type PointerEvent,
} from 'react';
import {
  edgesOf,
  offsetForDrag,
  sidewaysDelta,
  thumbOf,
  type Axis,
  type Extent,
  type Thumb,
} from './scrollbar';

interface ScrollAreaProps extends HTMLAttributes<HTMLDivElement> {
  /** `y` for a list down the screen, `x` for a row across it. */
  axis: Axis;
  /** Classes of the frame around the list, which is what the layout sees. */
  frameClassName?: string;
  /** Takes the element that scrolls, to bring an item into view with `reveal`. */
  scrollerRef?: (element: HTMLDivElement | null) => void;
}

/** Room left at each end of the track, in pixels. */
const INSET = 2;
/** The thumb stays this long after the list stops moving, in milliseconds. */
const LINGER = 900;

const extentOf = (element: HTMLElement, axis: Axis): Extent =>
  axis === 'y'
    ? { client: element.clientHeight, content: element.scrollHeight, offset: element.scrollTop }
    : { client: element.clientWidth, content: element.scrollWidth, offset: element.scrollLeft };

/**
 * A list that scrolls with the app's own scroll bar: a thin thumb in the
 * colours of the look, drawn over the list, that shows while the pointer
 * is on the list or the list moves. It takes no room, so the layout does
 * not jump when the list grows past the screen. The end where more of the
 * list is hidden fades out. A row across the screen (`x`) also scrolls
 * with an ordinary wheel.
 */
export function ScrollArea({
  axis,
  frameClassName = '',
  className = '',
  scrollerRef,
  children,
  ...rest
}: ScrollAreaProps) {
  const scroller = useRef<HTMLDivElement | null>(null);
  const [thumb, setThumb] = useState<Thumb | null>(null);
  const [edges, setEdges] = useState({ before: false, after: false });
  const [moving, setMoving] = useState(false);
  const [dragging, setDragging] = useState(false);
  const grab = useRef<{ pointer: number; from: number } | null>(null);
  const frame = useRef(0);
  const idle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const measure = useCallback(() => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const element = scroller.current;
      if (!element) return;
      const extent = extentOf(element, axis);
      const next = thumbOf(extent, extent.client - 2 * INSET);
      setThumb((old) => (old?.size === next?.size && old?.start === next?.start ? old : next));
      const ends = edgesOf(extent);
      setEdges((old) => (old.before === ends.before && old.after === ends.after ? old : ends));
    });
  }, [axis]);

  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    // The list changes size with the window, and its content with each
    // terminal opened, closed or folded away.
    const sizes = new ResizeObserver(measure);
    const watch = () => {
      sizes.disconnect();
      sizes.observe(element);
      for (const child of element.children) sizes.observe(child);
      measure();
    };
    const items = new MutationObserver(watch);
    items.observe(element, { childList: true });
    watch();
    const onScroll = () => {
      measure();
      setMoving(true);
      clearTimeout(idle.current);
      idle.current = setTimeout(() => setMoving(false), LINGER);
    };
    const onWheel = (event: WheelEvent) => {
      const delta = sidewaysDelta(event, element.clientWidth);
      if (delta) element.scrollLeft += delta;
    };
    element.addEventListener('scroll', onScroll, { passive: true });
    if (axis === 'x') element.addEventListener('wheel', onWheel, { passive: true });
    return () => {
      sizes.disconnect();
      items.disconnect();
      element.removeEventListener('scroll', onScroll);
      element.removeEventListener('wheel', onWheel);
      cancelAnimationFrame(frame.current);
      clearTimeout(idle.current);
    };
  }, [axis, measure]);

  const setScroller = useCallback(
    (element: HTMLDivElement | null) => {
      scroller.current = element;
      scrollerRef?.(element);
    },
    [scrollerRef],
  );

  const pointerAt = (event: PointerEvent) => (axis === 'y' ? event.clientY : event.clientX);

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    const element = scroller.current;
    if (!element || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    grab.current = { pointer: pointerAt(event), from: extentOf(element, axis).offset };
    setDragging(true);
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const element = scroller.current;
    if (!element || !grab.current) return;
    const extent = extentOf(element, axis);
    const offset = offsetForDrag(
      grab.current.from,
      pointerAt(event) - grab.current.pointer,
      extent,
      extent.client - 2 * INSET,
    );
    if (axis === 'y') element.scrollTop = offset;
    else element.scrollLeft = offset;
  };

  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (!grab.current) return;
    grab.current = null;
    setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
  };

  const shown = moving || dragging;
  return (
    <div className={`group/scroll relative ${frameClassName}`}>
      <div
        {...rest}
        ref={setScroller}
        data-axis={axis}
        data-before={edges.before ? '' : undefined}
        data-after={edges.after ? '' : undefined}
        className={`term-scroll h-full w-full ${
          axis === 'y' ? 'overflow-x-hidden overflow-y-auto' : 'overflow-x-auto overflow-y-hidden'
        } ${className}`}
      >
        {children}
      </div>
      {thumb && (
        <div
          aria-hidden="true"
          data-scroll-thumb
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          style={
            axis === 'y'
              ? { top: INSET + thumb.start, height: thumb.size }
              : { left: INSET + thumb.start, width: thumb.size }
          }
          // Hidden, it lets clicks through to the list under it.
          className={`absolute z-10 rounded-full transition-[opacity,background-color] duration-300 ${
            axis === 'y' ? 'right-[2px] w-[5px]' : 'top-0 h-[3px]'
          } ${dragging ? 'bg-fg/55' : 'bg-fg/25 hover:bg-fg/45'} ${
            shown
              ? 'pointer-events-auto opacity-100'
              : 'pointer-events-none opacity-0 group-hover/scroll:pointer-events-auto group-hover/scroll:opacity-100'
          }`}
        />
      )}
    </div>
  );
}
