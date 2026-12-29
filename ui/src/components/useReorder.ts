/**
 * Dragging items of a list to put them in another order: the tabs of the
 * tab bar, the terminals of the sidebar. It works with the pointer, not the
 * drag and drop of the page: on Windows the window takes that for the files
 * dropped on it.
 *
 * A press becomes a drag once the pointer moves a few pixels, so a click
 * still opens the item. Ctrl or Shift with the click pick items instead, and
 * buttons other than the handle (`data-drag-handle`) keep their own click.
 * Escape lets the item go where it was.
 */

import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { dropBefore, type Dragging, type Span } from '../stores/tabLayout';

export type { Dragging };

/** How far, in pixels, the pointer goes before a press becomes a drag. */
const DRAG_PX = 5;
/** Near this many pixels of the edge of its list, the list scrolls. */
const EDGE_PX = 28;
/** By how many pixels it scrolls on each move of the pointer there. */
const SCROLL_PX = 14;

export interface Reorder {
  dragging: Dragging | null;
  /** What each item of group `group` needs to be dragged and found. */
  itemProps: (
    id: number,
    group: string,
  ) => {
    'data-reorder-group': string;
    'data-reorder-id': number;
    onPointerDown: (event: PointerEvent<HTMLElement>) => void;
  };
}

/**
 * Lets the items be dragged along `axis`. `onMove` gets the item and the one
 * it goes before (`null`: the end); `scroller` is the list that scrolls, if
 * any, so that dragging near its edge reaches the items out of sight.
 */
export function useReorder(
  axis: 'x' | 'y',
  onMove: (id: number, before: number | null) => void,
  scroller?: () => HTMLElement | null,
): Reorder {
  const [dragging, setDragging] = useState<Dragging | null>(null);
  const moveRef = useRef(onMove);
  useEffect(() => {
    moveRef.current = onMove;
  }, [onMove]);
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);

  const begin = useCallback(
    (event: PointerEvent<HTMLElement>, id: number, group: string) => {
      if (event.button !== 0 || event.ctrlKey || event.shiftKey || event.metaKey || event.altKey) {
        return;
      }
      const target = event.target as Element;
      if (target.closest('input, textarea')) return;
      const button = target.closest('button');
      if (button && !button.hasAttribute('data-drag-handle')) return;
      stop.current?.();

      const from = { x: event.clientX, y: event.clientY };
      let moved = false;
      let before: number | null = null;
      const along = (e: { clientX: number; clientY: number }) =>
        axis === 'x' ? e.clientX : e.clientY;
      const spans = (): Span[] =>
        [
          ...document.querySelectorAll<HTMLElement>(`[data-reorder-group="${CSS.escape(group)}"]`),
        ].map((element) => {
          const box = element.getBoundingClientRect();
          return {
            id: Number(element.dataset.reorderId),
            start: axis === 'x' ? box.left : box.top,
            end: axis === 'x' ? box.right : box.bottom,
          };
        });

      const move = (e: globalThis.PointerEvent) => {
        if (!moved) {
          if (Math.hypot(e.clientX - from.x, e.clientY - from.y) < DRAG_PX) return;
          moved = true;
        }
        e.preventDefault();
        const at = along(e);
        const list = scroller?.();
        if (list) {
          const box = list.getBoundingClientRect();
          const low = axis === 'x' ? box.left : box.top;
          const high = axis === 'x' ? box.right : box.bottom;
          const step = at < low + EDGE_PX ? -SCROLL_PX : at > high - EDGE_PX ? SCROLL_PX : 0;
          if (step !== 0) list.scrollBy(axis === 'x' ? { left: step } : { top: step });
        }
        before = dropBefore(spans(), at, id);
        setDragging({ id, group, before });
      };
      const up = () => {
        const dropped = moved;
        end();
        if (!dropped) return;
        moveRef.current(id, before);
        // The click that ends a drag does not open the item.
        const swallow = (e: MouseEvent) => {
          e.stopPropagation();
          e.preventDefault();
        };
        window.addEventListener('click', swallow, { capture: true, once: true });
        window.setTimeout(() => window.removeEventListener('click', swallow, true), 0);
      };
      const key = (e: KeyboardEvent) => {
        if (e.key !== 'Escape' || !moved) return;
        e.preventDefault();
        e.stopPropagation();
        end();
      };
      const end = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', end);
        window.removeEventListener('keydown', key, true);
        stop.current = null;
        setDragging(null);
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', end);
      window.addEventListener('keydown', key, true);
      stop.current = end;
    },
    [axis, scroller],
  );

  const itemProps = useCallback(
    (id: number, group: string) => ({
      'data-reorder-group': group,
      'data-reorder-id': id,
      onPointerDown: (event: PointerEvent<HTMLElement>) => begin(event, id, group),
    }),
    [begin],
  );

  return { dragging, itemProps };
}
