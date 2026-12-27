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
import { useIconSizes, useSizedIcon } from '../../iconSizes';
import { useTextScale } from '../../textScale';

// One act a swipe shows: its words and icon, and what it does or the address it follows. The first is on the brand’s colour, the others on the sunken grey.
export type RowAct = { label: string; icon: ReactNode; onClick?: () => void; href?: string };

// The width of one act, in px: what a swipe opens by, for each act. Its one home: the stylesheet reads it as `--act-width` from the row's root.
const ACT_WIDTH = 80;
// How far a drag must go, in px, before it is told from a tap, and what a swipe is: more across than down.
const SLOP = 8;

/** See its gallery entry. */
export function ListRow({
  lead,
  leadFirst,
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
}: {
  lead?: ReactNode;
  /** `lead` is part of what the row says, not its picture: it stands on the name's first line and is heard before the name. */
  leadFirst?: boolean | undefined;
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
      className={classes.root}
      style={{ '--act-width': `${actWidth}px` } as CSSProperties}
      data-row-open={swiped || undefined}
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
          aria-labelledby={lead && leadFirst ? `${id}-lead ${id}-name` : `${id}-name`}
          aria-describedby={line || placeholder ? `${id}-line` : undefined}
          onClick={() => {
            if (justSwiped.current) justSwiped.current = false;
            else if (swiped) onSwiped(false);
            else onOpen();
          }}
        >
          {lead && (
            <span
              id={leadFirst ? `${id}-lead` : undefined}
              className={leadFirst ? `${classes.lead} ${classes.leadFirst}` : classes.lead}
            >
              {lead}
            </span>
          )}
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
            <IconDots size={icons.field} />
          </button>
        )}
      </div>
      <div className={classes.acts} style={{ width: reach }}>
        {acts.map(({ label, icon, onClick, href }, index) => {
          const actLook = `${classes.act} ${index === 0 ? classes.main : classes.other}`;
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
              className={actLook}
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
              className={actLook}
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
