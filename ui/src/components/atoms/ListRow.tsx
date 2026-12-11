import {
  type CSSProperties,
  type FocusEvent,
  type PointerEvent,
  type ReactNode,
  useId,
  useRef,
  useState,
} from 'react';
import { IconDots } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import classes from './ListRow.module.css';
import { useIconSizes, useSizedIcon, useTextScale } from '../../useMatches';

// One act a swipe shows: its words and icon, and what it does or the address it follows. The first is on the brand’s colour, the others on the sunken grey.
export type RowAct = { label: string; icon: ReactNode; onClick?: () => void; href?: string };

// The width of one act, in px: what a swipe opens by, for each act. Its one home: the stylesheet reads it as `--act-width` from the row's root.
const ACT_WIDTH = 80;
// How far a drag must go, in px, before it is told from a tap, and what a swipe is: more across than down.
const SLOP = 8;

/** One record of a phone’s list: 64 px, its picture (`lead`), its name (grey where `dim` says the record is locked) and under it one muted line (or, where that is empty, the `placeholder` it is given: a `Placeholder`), a tag after the line (never shrunk or cut: the line’s words give way to it), and a hairline across the full width between rows (none above a group’s first row). It is one press that opens the record, named by the name alone, the line its description. The acts it is given wait behind it: a drag to the left, more across than down, slides the row over them (a vertical drag still scrolls the page) and a press on the open row closes it; the acts follow the row in the tab order and the row slides open while one holds the keyboard’s focus (not a tap’s, nor a focus returned after a dialog closed), so a keyboard and a reader reach them. At its end sits an action icon (three dots, a 44 px press beside the row’s press, never inside it) named for a reader of the screen by the name, that calls `onMenu` (the list draws the sheet it opens; none given draws no icon). It holds no state: the screen says whether the swipe is open (`swiped`) and hears each change. Given `look="calm"` (the staff list's, on a phone) it is drawn as a quiet list: white ground, 66 px, the name at `--credo-row-name-size` and its line at `--credo-row-line-size`, the words wrapping, never cut, and the action icon a 48 px press 4 px from the edge. */
export function ListRow({
  lead,
  name,
  line,
  placeholder,
  tag,
  dim,
  first,
  acts = [],
  onMenu,
  swiped,
  onSwiped,
  onOpen,
  look,
}: {
  lead?: ReactNode;
  name: string;
  line?: ReactNode;
  placeholder?: ReactNode;
  tag?: ReactNode;
  dim?: boolean;
  first?: boolean;
  acts?: RowAct[];
  onMenu?: () => void;
  swiped: boolean;
  onSwiped: (open: boolean) => void;
  onOpen: () => void;
  look?: 'calm';
}) {
  const id = useId();
  const icons = useIconSizes();
  const sized = useSizedIcon();
  const { t } = useTranslation();
  // An act's width grows with the text size, so the row slides as far as the acts are wide.
  const actWidth = ACT_WIDTH * useTextScale();
  const reach = actWidth * acts.length;
  // The drag in hand: where it started, whether it has become a swipe, and how far the row is drawn from its place.
  const drag = useRef<{ x: number; y: number; swiping: boolean } | null>(null);
  const [moved, setMoved] = useState<number | null>(null);
  // A swipe ends in a click on the row, which must not open the person.
  const justSwiped = useRef(false);
  const shown = moved ?? (swiped ? -reach : 0);
  const onMove = (event: PointerEvent) => {
    const start = drag.current!;
    const across = event.clientX - start.x;
    const down = event.clientY - start.y;
    if (!start.swiping) {
      if (Math.max(Math.abs(across), Math.abs(down)) < SLOP) return;
      if (Math.abs(across) <= Math.abs(down)) {
        drag.current = null;
        return;
      }
      start.swiping = true;
    }
    const base = swiped ? -reach : 0;
    setMoved(Math.min(0, Math.max(-reach, base + across)));
  };
  const onEnd = () => {
    const start = drag.current;
    drag.current = null;
    if (start?.swiping) {
      justSwiped.current = true;
      onSwiped(shown < -reach / 2);
    }
    setMoved(null);
  };
  // An act opens its row on the keyboard's focus only: a focus given back by a closed dialog or taken by a tap must not slide it open.
  const openOnKeyboard = (event: FocusEvent<HTMLElement>) => {
    if (event.currentTarget.matches(':focus-visible')) onSwiped(true);
  };
  return (
    <div
      className={look === 'calm' ? `${classes.root} ${classes.calm}` : classes.root}
      style={{ '--act-width': `${actWidth}px` } as CSSProperties}
      data-row-open={swiped || undefined}
      data-look={look}
    >
      {!first && <div className={classes.divider} aria-hidden />}
      <div
        className={moved === null ? classes.slide : `${classes.slide} ${classes.dragging}`}
        style={{ transform: `translateX(${shown}px)` }}
        onPointerDown={(event) => {
          if (acts.length === 0) return;
          justSwiped.current = false;
          drag.current = { x: event.clientX, y: event.clientY, swiping: false };
        }}
        onPointerMove={(event) => {
          if (drag.current) onMove(event);
        }}
        onPointerUp={onEnd}
        onPointerCancel={onEnd}
      >
        <button
          type="button"
          className={classes.row}
          aria-labelledby={`${id}-name`}
          aria-describedby={line || placeholder ? `${id}-line` : undefined}
          onClick={() => {
            if (justSwiped.current) justSwiped.current = false;
            else if (swiped) onSwiped(false);
            else onOpen();
          }}
        >
          {lead && <span className={classes.lead}>{lead}</span>}
          <span className={classes.text}>
            <span
              id={`${id}-name`}
              className={dim ? `${classes.name} ${classes.dim}` : classes.name}
            >
              {name}
            </span>
            {(line || placeholder || tag) && (
              <span className={classes.line}>
                {(line || placeholder) && (
                  <span id={`${id}-line`} className={classes.words}>
                    {line || placeholder}
                  </span>
                )}
                {tag}
              </span>
            )}
          </span>
        </button>
        {onMenu && (
          <button
            type="button"
            className={classes.dots}
            aria-label={t('parts.rowActs', { name })}
            aria-haspopup="dialog"
            onClick={onMenu}
          >
            <IconDots size={look === 'calm' ? icons.field : icons.button} />
          </button>
        )}
      </div>
      <div className={classes.acts} style={{ width: reach }}>
        {acts.map(({ label, icon, onClick, href }, index) => {
          const look = `${classes.act} ${index === 0 ? classes.main : classes.other}`;
          const inside = (
            <>
              {sized(icon)}
              <span>{label}</span>
            </>
          );
          return href === undefined ? (
            <button
              key={label}
              type="button"
              className={look}
              onFocus={openOnKeyboard}
              onClick={() => {
                onClick?.();
                onSwiped(false);
              }}
            >
              {inside}
            </button>
          ) : (
            <a
              key={label}
              href={href}
              className={look}
              onFocus={openOnKeyboard}
              onClick={() => onSwiped(false)}
            >
              {inside}
            </a>
          );
        })}
      </div>
    </div>
  );
}
