import { Group, Portal, Stack, Text } from '@mantine/core';
import {
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type Ref,
} from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { Dialog } from '../components/organisms/Dialog';
import { REDUCED_MOTION_QUERY, SHORT_QUERY, TYPE } from '../design-system/tokens';
import { holds, type Part, partOf, type Span, turned, yearsOf } from '../dayWheel';
import { useMatches } from '../useMatches';
import classes from './DayWheels.module.css';

/** A row's height where the page cannot be measured. */
const ROW_PX = 44;
/** How long a wheel lies still before it is at rest, where the browser says no `scrollend`. */
const QUIET_MS = 120;

const mod = (n: number, by: number) => ((n % by) + by) % by;

/** The sheet Escape closes. Its listener is added as the app loads, so it runs before the listener of every window
 * opened later: the sheet closes alone, never the window under it. */
let escape: (() => void) | null = null;
if (typeof window !== 'undefined')
  window.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Escape' || escape === null) return;
      event.stopImmediatePropagation();
      escape();
    },
    true,
  );

/** What a wheel says of itself to the sheet: the value it stands on while the person still turns it, else none. */
type Turning = { pending: () => number | null };

/** One wheel: the browser's scroll, snapping a row to the middle. `copies` of its values stand one after another so that
 * it goes round; at rest it jumps back to the middle one, which draws the same and chooses nothing. */
function Wheel({
  handle,
  name,
  values,
  value,
  copies,
  span,
  part,
  onRest,
  onStep,
}: {
  handle: Ref<Turning>;
  name: string;
  values: number[];
  value: number;
  copies: number;
  span: Span;
  part: Part;
  onRest: (value: number) => void;
  onStep: (by: number) => void;
}) {
  const still = useMatches(null, REDUCED_MOTION_QUERY);
  const box = useRef<HTMLDivElement>(null);
  const moving = useRef(false);
  const touching = useRef(false);
  const placed = useRef(false);
  const shown = useRef(value);
  const marked = useRef<Element | null>(null);
  // The row we are taking the wheel to, until it lies there or the person takes it: a scroll of ours chooses nothing.
  const glide = useRef<number | null>(null);
  // Counted at every rest, so that a wheel resting on a value not kept goes back to the one that is.
  const [rests, setRests] = useState(0);
  const length = values.length;
  const middle = Math.floor(copies / 2) * length;

  const rows = () => box.current!.firstElementChild!.children;
  // The height as laid out, fraction and all: a whole px short or over, added up over the rows above, is another row. It
  // is read from the style, which a sheet still sliding or growing into place does not change.
  const rowHeight = () => parseFloat(getComputedStyle(rows()[0]).height) || ROW_PX;
  const rowAt = () => Math.round(box.current!.scrollTop / rowHeight());
  const mark = (at: number) => {
    const row = rows()[at];
    if (row === undefined || row === marked.current) return;
    marked.current?.removeAttribute('data-at');
    row.setAttribute('data-at', '');
    marked.current = row;
  };

  const rest = () => {
    if (touching.current) return;
    const at = rowAt();
    // Still on our way: a pause in the glide is no rest.
    if (glide.current !== null && at !== glide.current) return;
    glide.current = null;
    moving.current = false;
    const index = mod(at, length);
    if (copies > 1 && at !== middle + index) {
      glide.current = middle + index;
      box.current!.scrollTop = (middle + index) * rowHeight();
      mark(middle + index);
    }
    onRest(values[index]);
    setRests((n) => n + 1);
  };
  // The listeners are added once; they call what the last draw made.
  const latest = useRef({ rest, rowAt, mark });
  useLayoutEffect(() => {
    latest.current = { rest, rowAt, mark };
  });

  useImperativeHandle(handle, () => ({
    pending: () => (moving.current && glide.current === null ? values[mod(rowAt(), length)] : null),
  }));

  useLayoutEffect(() => {
    const el = box.current!;
    const changed = shown.current !== value;
    shown.current = value;
    // A wheel under the finger is left alone unless another wheel moved it.
    if (placed.current && moving.current && !changed) return;
    const index = values.indexOf(value);
    let at = middle + index;
    if (placed.current) {
      const from = rowAt();
      let by = index - mod(from, length);
      if (copies > 1 && Math.abs(by) > length / 2) by -= Math.sign(by) * length;
      at = from + by;
    }
    const top = at * rowHeight();
    mark(at);
    const first = !placed.current;
    if (Math.abs(el.scrollTop - top) > 1 || (glide.current !== null && glide.current !== at)) {
      glide.current = at;
      if (placed.current && !still && typeof el.scrollTo === 'function')
        el.scrollTo({ top, behavior: 'smooth' });
      else el.scrollTop = top;
    }
    placed.current = true;
    // As the sheet opens, a browser that had not laid the wheel out yet is told again, with no glide.
    if (first && typeof requestAnimationFrame === 'function')
      requestAnimationFrame(() => {
        if (moving.current || Math.abs(el.scrollTop - top) <= 1) return;
        glide.current = at;
        el.scrollTop = top;
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- moved by the value and by a rest, never by a new list alike
  }, [value, length, rests]);

  useEffect(() => {
    const el = box.current!;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const ends = 'onscrollend' in window;
    const later = () => {
      clearTimeout(timer);
      timer = setTimeout(() => latest.current.rest(), QUIET_MS);
    };
    const scroll = () => {
      moving.current = true;
      latest.current.mark(latest.current.rowAt());
      clearTimeout(timer);
      if (!ends) later();
    };
    const end = () => latest.current.rest();
    // A finger or a mouse's wheel: the wheel is the person's again, its inertia too.
    const hand = () => {
      glide.current = null;
    };
    const down = () => {
      hand();
      touching.current = true;
      clearTimeout(timer);
    };
    const up = () => {
      touching.current = false;
      // A finger held still and lifted: no scroll, and no `scrollend`, follows.
      if (moving.current) later();
    };
    const listeners = [
      ['scroll', scroll],
      ['scrollend', end],
      ['touchstart', down],
      ['touchmove', hand],
      ['wheel', hand],
      ['touchend', up],
      ['touchcancel', up],
    ] as const;
    for (const [type, listener] of listeners)
      el.addEventListener(type, listener, { passive: true });
    return () => {
      clearTimeout(timer);
      for (const [type, listener] of listeners) el.removeEventListener(type, listener);
    };
  }, []);

  const keys = (event: KeyboardEvent) => {
    const to = {
      ArrowUp: () => onStep(1),
      ArrowDown: () => onStep(-1),
      Home: () => onRest(values[0]),
      End: () => onRest(values[length - 1]),
    }[event.key];
    if (!to) return;
    event.preventDefault();
    to();
  };

  const pale = new Set(values.filter((one) => !holds(part, one, span)));
  return (
    <div
      ref={box}
      className={classes.wheel}
      role="spinbutton"
      tabIndex={0}
      aria-label={name}
      aria-valuenow={value}
      aria-valuemin={values[0]}
      aria-valuemax={values[length - 1]}
      data-still={length === 1 || undefined}
      onKeyDown={keys}
    >
      <div className={classes.list} aria-hidden>
        {Array.from({ length: copies * length }, (_, at) => {
          const one = values[at % length];
          return (
            <div
              key={at}
              className={classes.row}
              data-pale={pale.has(one) || undefined}
              onClick={() => onRest(one)}
            >
              {one}
            </div>
          );
        })}
      </div>
    </div>
  );
}

const DAYS = Array.from({ length: 31 }, (_, at) => at + 1);
const MONTHS = Array.from({ length: 12 }, (_, at) => at + 1);
// Enough turns of the wheels that go round for a hard flick not to reach an end.
const DAY_TURNS = 7;
const MONTH_TURNS = 15;

/** The sheet a phone's date box opens: the day held said under the title, the presses that answer whole, the three
 * wheels and the foot. It is drawn beside whatever window holds the box, so that its width and dark ground are the
 * screen's. Nothing reaches the box until `onKeep` or a press. */
export function DaySheet({
  title,
  subject,
  presses = [],
  day,
  span,
  step,
  onDay,
  done,
  other,
  onKeep,
  onClose,
}: {
  title: string;
  /** The line under the title, saying the day on the wheels. */
  subject: string;
  presses?: { label: string; onPress: () => void }[] | undefined;
  /** The day on the wheels. */
  day: string;
  span: Span;
  /** Which of a range's steps this is: the wheels of another step are new wheels, which open where told. */
  step?: string;
  onDay: (day: string) => void;
  done: string;
  other: { label: string; onClick: () => void };
  /** The day kept, by the main act. */
  onKeep: (day: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const short = useMatches(null, SHORT_QUERY);
  const wheels = {
    day: useRef<Turning>(null),
    month: useRef<Turning>(null),
    year: useRef<Turning>(null),
  };
  useEffect(() => {
    escape = onClose;
    return () => {
      escape = null;
    };
  }, [onClose]);
  // A wheel still turning as the main act is pressed is taken where it stands.
  const keep = () => {
    let kept = day;
    for (const part of ['day', 'month', 'year'] as const) {
      const value = wheels[part].current?.pending() ?? null;
      if (value !== null) kept = turned(kept, part, value, span);
    }
    onKeep(kept);
  };
  const columns = [
    { part: 'day', name: t('fields.wheelDay'), values: DAYS, copies: DAY_TURNS },
    { part: 'month', name: t('fields.wheelMonth'), values: MONTHS, copies: MONTH_TURNS },
    { part: 'year', name: t('fields.wheelYear'), values: yearsOf(span), copies: 1 },
  ] as const;
  // The next value along a wheel that changes the day: a day the month has not would leave it where it was.
  const stepped = (part: Part, values: readonly number[], by: number, round: boolean) => {
    const from = values.indexOf(partOf(day, part));
    for (let n = 1; n < values.length; n += 1) {
      const at = from + by * n;
      if (!round && (at < 0 || at >= values.length)) return;
      const next = turned(day, part, values[mod(at, values.length)], span);
      if (next !== day) return onDay(next);
    }
  };
  return (
    // a node of its own, made as the sheet opens, so that it stands after the window on the page
    <Portal reuseTargetNode={false}>
      <Dialog
        opened
        sheet
        quiet
        onClose={onClose}
        title={title}
        subject={subject}
        acts={{ main: { label: done, onClick: keep }, others: [other] }}
      >
        <Stack gap="xs">
          {presses.length > 0 && (
            <Group gap="xs">
              {presses.map(({ label, onPress }) => (
                <ActionButton key={label} meaning="other" onClick={onPress}>
                  {label}
                </ActionButton>
              ))}
            </Group>
          )}
          <div>
            <div className={classes.names} aria-hidden>
              {columns.map(({ name }) => (
                <Text key={name} span {...TYPE.caption}>
                  {name}
                </Text>
              ))}
            </div>
            <div
              key={step}
              className={classes.wheels}
              style={{ '--rows': short ? 3 : 5 } as CSSProperties}
            >
              <div className={classes.frame} aria-hidden />
              {columns.map(({ part, name, values, copies }) => (
                <Wheel
                  key={part}
                  handle={wheels[part]}
                  name={name}
                  part={part}
                  values={[...values]}
                  copies={copies}
                  span={span}
                  value={partOf(day, part)}
                  onRest={(value) => onDay(turned(day, part, value, span))}
                  onStep={(by) => stepped(part, values, by, copies > 1)}
                />
              ))}
            </div>
          </div>
        </Stack>
      </Dialog>
    </Portal>
  );
}
