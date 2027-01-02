/*
 * A row of one list dragged by its handle to another place, with the app's own pointer code. While a row is in hand no
 * row changes place in the page's tree (a row re-inserted mid-drag can lose its touch): the rows are held as they stood
 * when it was lifted, the dragged one and those it passes move by `transform`, and the order changes at the drop. Near
 * the screen's ends the page scrolls, faster nearer the edge. A cancelled touch, a lost capture or Escape puts the row
 * back. Each row carries `data-row` with its id inside `list`, and the handle `touch-action: none`.
 */
import {
  type MouseEvent,
  type PointerEvent,
  type RefObject,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

/** How far the pointer goes before a press is a drag, in px. */
const DRAG_STARTS = 6;
/** How near an end of the screen the page starts to scroll, in px, and the most it scrolls a frame. */
const EDGE = 64;
const FASTEST = 14;

type Span = { id: string; top: number; height: number };

type Hand<Row> = {
  pointer: number;
  id: string;
  /** Where it was pressed, on the screen and, with the scroll, in the page. */
  x: number;
  y: number;
  start: number;
  /** The pointer's place on the screen now. */
  at: number;
  rows: readonly Row[];
  /** Each row's place in the page as the drag began; none before it is one. */
  spans?: Span[];
  to: number;
};

type Drawn<Row> = { id: string; rows: readonly Row[]; shifts: Record<string, number> };

/** What covers the screen's ends: the app bar above, where one is drawn and still on the screen (a phone's goes up with the page), and the page's foot below, drawn wherever a list is dragged. */
const ends = () => ({
  // A phone draws no bar at the sort page's address.
  top: Math.max(
    0,
    document.querySelector('.mantine-AppShell-header')?.getBoundingClientRect().bottom ?? 0,
  ),
  bottom: document.querySelector('[data-testid="page-foot"]')!.getBoundingClientRect().top,
});

/** How far the page scrolls this frame with the pointer at `y`: none away from the ends. */
function pull(y: number) {
  const { top, bottom } = ends();
  const speed = (into: number) => Math.ceil((Math.min(into, EDGE) / EDGE) * FASTEST);
  if (y < top + EDGE) return -speed(top + EDGE - y);
  if (y > bottom - EDGE) return speed(y - bottom + EDGE);
  return 0;
}

/**
 * `rows` as they are to be drawn, and the drag over them. `onDrop` is told the dragged row's id and the ids that stood
 * after the place it was dropped at, none where it was dropped last; a drop where it was tells nothing.
 */
export function useRowDrag<Row>({
  list,
  rows,
  idOf,
  disabled,
  onDrop,
}: {
  list: RefObject<HTMLElement | null>;
  rows: readonly Row[];
  idOf: (row: Row) => string;
  disabled: boolean;
  onDrop: (id: string, followers: string[]) => void;
}) {
  const hand = useRef<Hand<Row> | null>(null);
  const [drawn, setDrawn] = useState<Drawn<Row>>();
  /** The click that follows a drag is not a press. */
  const swallowed = useRef(false);

  /** Where the dragged row is, from the pointer and the scroll together, and which rows make room for it. */
  const follow = useCallback(() => {
    const held = hand.current!;
    const spans = held.spans!;
    const from = spans.findIndex(({ id }) => id === held.id);
    const own = spans[from];
    const first = spans[0];
    const last = spans.at(-1)!;
    // Held within the list, so the page never grows under it.
    const moved = Math.min(
      Math.max(held.at + window.scrollY - held.start, first.top - own.top),
      last.top + last.height - own.height - own.top,
    );
    const top = own.top + moved;
    const others = spans.filter(({ id }) => id !== held.id);
    // Before the first row whose middle the dragged row's near edge has not passed.
    held.to = others.filter((other, index) => {
      const middle = other.top + other.height / 2;
      return index < from ? top > middle : top + own.height > middle;
    }).length;
    // two rows or more: a day of one note is offered no order (`toSort`)
    const gap = spans[1].top - first.top - first.height;
    const shifts: Record<string, number> = { [held.id]: moved };
    others.forEach(({ id }, index) => {
      if (index >= from && index < held.to) shifts[id] = -(own.height + gap);
      if (index < from && index >= held.to) shifts[id] = own.height + gap;
    });
    setDrawn({ id: held.id, rows: held.rows, shifts });
  }, []);

  /** The hand let go: the rows stand as the page has them again. */
  const release = useCallback(() => {
    const held = hand.current;
    hand.current = null;
    if (held?.spans) {
      swallowed.current = true;
      setDrawn(undefined);
    }
    return held;
  }, []);

  const dragging = drawn !== undefined;
  useEffect(() => {
    if (!dragging) return;
    let frame = 0;
    const scroll = () => {
      const held = hand.current!;
      const by = pull(held.at);
      const before = window.scrollY;
      if (by !== 0) window.scrollBy(0, by);
      if (window.scrollY !== before) follow();
      frame = requestAnimationFrame(scroll);
    };
    frame = requestAnimationFrame(scroll);
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') release();
    };
    window.addEventListener('keydown', escape);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown', escape);
    };
  }, [dragging, follow, release]);

  /** The pointer's events of one row's handle. */
  const handle = (id: string) => ({
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      // A second finger is ignored.
      if (hand.current || disabled || event.button !== 0) return;
      swallowed.current = false;
      event.currentTarget.setPointerCapture?.(event.pointerId);
      hand.current = {
        pointer: event.pointerId,
        id,
        x: event.clientX,
        y: event.clientY,
        start: event.clientY + window.scrollY,
        at: event.clientY,
        rows,
        to: 0,
      };
    },
    onPointerMove: (event: PointerEvent) => {
      const held = hand.current;
      if (held?.pointer !== event.pointerId) return;
      held.at = event.clientY;
      if (!held.spans) {
        if (Math.hypot(event.clientX - held.x, event.clientY - held.y) < DRAG_STARTS) return;
        held.spans = held.rows.map((row) => {
          const box = list.current!.querySelector(`[data-row="${idOf(row)}"]`)!;
          const { top, height } = box.getBoundingClientRect();
          return { id: idOf(row), top: top + window.scrollY, height };
        });
      }
      follow();
    },
    onPointerUp: (event: PointerEvent) => {
      if (hand.current?.pointer !== event.pointerId) return;
      const held = release()!;
      if (!held.spans) return;
      const from = held.spans.findIndex((span) => span.id === held.id);
      if (held.to === from) return;
      const others = held.spans.map((span) => span.id).filter((other) => other !== held.id);
      onDrop(held.id, others.slice(held.to));
    },
    onPointerCancel: (event: PointerEvent) => {
      if (hand.current?.pointer === event.pointerId) release();
    },
    onLostPointerCapture: (event: PointerEvent) => {
      if (hand.current?.pointer === event.pointerId) release();
    },
    onClickCapture: (event: MouseEvent) => {
      // A keyboard's click (`detail` 0) is always a press.
      if (!swallowed.current || event.detail === 0) return;
      swallowed.current = false;
      event.preventDefault();
      event.stopPropagation();
    },
  });

  return {
    rows: drawn?.rows ?? rows,
    /** The row in hand. */
    dragged: drawn?.id,
    /** How far a row is drawn from its place, down the page. */
    shiftOf: (id: string) => drawn?.shifts[id] ?? 0,
    handle,
  };
}
