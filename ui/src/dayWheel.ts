/**
 * What the phone's day wheels may hold: a pure judge over `YYYY-MM-DD` days, so that only a day the box takes is ever
 * kept.
 */

type Day = string;

/** One wheel. */
export type Part = 'day' | 'month' | 'year';

/** The box's own first and last day, either or both left out. */
export type Bounds = { min?: Day | undefined; max?: Day | undefined };

/** The first and the last day the wheels can stand on. */
export type Span = { min: Day; max: Day };

/** Where the year's wheel starts on a box with no first day, and how far past today it goes on one with no last. */
const FIRST_DAY = '1920-01-01';
const YEARS_AHEAD = 10;

const iso = (year: number, month: number, day: number) =>
  `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

const read = (day: Day) => ({
  year: Number(day.slice(0, 4)),
  month: Number(day.slice(5, 7)),
  day: Number(day.slice(8)),
});

/** The last day of a month, 29 February in a leap year. */
const lastOf = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();

const earlier = (one: Day, other: Day) => (one < other ? one : other);
const later = (one: Day, other: Day) => (one > other ? one : other);

/** A day's wheel's value. */
export const partOf = (day: Day, part: Part) => read(day)[part];

/** A day brought inside the span. */
export const within = (day: Day, { min, max }: Span) => later(min, earlier(day, max));

/** The days the wheels span: the box's bounds; a side with none reaches from 1920, or to ten years after today, and
 * further where the box already holds a day beyond it. */
export function spanOf(bounds: Bounds, today: Day, held?: Day | null): Span {
  const min = bounds.min ?? earlier(FIRST_DAY, held || FIRST_DAY);
  const last = iso(read(today).year + YEARS_AHEAD, 12, 31);
  const max = bounds.max ?? later(last, held || last);
  return { min, max: later(min, max) };
}

/** The years of the year's wheel. */
export function yearsOf({ min, max }: Span) {
  const first = read(min).year;
  return Array.from({ length: read(max).year - first + 1 }, (_, at) => first + at);
}

/** Every allowed day that holds `value` on the wheel `part`: one a month for a day; for a month or a year, the one
 * in it nearest to the day `held`. */
function* daysWith(part: Part, value: number, held: Day, span: Span) {
  const at = read(held);
  for (const year of yearsOf(span)) {
    if (part === 'day') {
      for (let month = 1; month <= 12; month += 1) {
        const one = iso(year, month, value);
        if (value <= lastOf(year, month) && one >= span.min && one <= span.max) yield one;
      }
      continue;
    }
    if (part === 'year' && year !== value) continue;
    const month = part === 'month' ? value : at.month;
    const from = later(span.min, part === 'month' ? iso(year, month, 1) : iso(year, 1, 1));
    const to = earlier(
      span.max,
      part === 'month' ? iso(year, month, lastOf(year, month)) : iso(year, 12, 31),
    );
    if (from <= to)
      yield within(iso(year, month, Math.min(at.day, lastOf(year, month))), { min: from, max: to });
  }
}

/** Whether any allowed day holds this value: one none holds is drawn paler. */
export const holds = (part: Part, value: number, span: Span) =>
  !daysWith(part, value, span.min, span).next().done;

const apart = (one: Day, other: Day) => Math.abs(Date.parse(one) - Date.parse(other));

/**
 * The day kept once the wheel `part` rests on `value`, from the day `held`: a day the month has not becomes its last;
 * a date outside the span keeps the value just chosen and moves the other wheels to the nearest allowed day that holds
 * it; where none does, the nearest allowed day.
 */
export function turned(held: Day, part: Part, value: number, span: Span): Day {
  const next = { ...read(held), [part]: value };
  const picked = iso(next.year, next.month, Math.min(next.day, lastOf(next.year, next.month)));
  if (picked >= span.min && picked <= span.max) return picked;
  let best: Day | null = null;
  for (const one of daysWith(part, partOf(picked, part), held, span))
    if (best === null || apart(one, held) < apart(best, held)) best = one;
  return best ?? within(picked, span);
}

/** Where the wheels open: the box's day; empty, today, or `yearsBack` years before it; always inside the span. */
export function opensOn(value: Day | null, today: Day, span: Span, yearsBack = 0): Day {
  if (value) return within(value, span);
  const { year, month, day } = read(today);
  const back = year - yearsBack;
  return within(iso(back, month, Math.min(day, lastOf(back, month))), span);
}

/** A press over the wheels that answers whole. */
export type Quick = { key: 'today' | 'tomorrow' | 'yesterday'; day: Day };

const moved = (day: Day, by: number) =>
  new Date(Date.parse(day) + by * 86_400_000).toISOString().slice(0, 10);

/** The near days a day's pills name, in their order, each with how far it is from today. */
const NEAR = {
  ordered: [
    { key: 'today', by: 0 },
    { key: 'yesterday', by: -1 },
  ],
  delivery: [
    { key: 'tomorrow', by: 1 },
    { key: 'today', by: 0 },
  ],
} as const;

/** Which day a pick is of: the order's own, or a delivery's. */
export type PickKind = keyof typeof NEAR;

/** The pills of a day pick: the named days the bounds take, and the filled one, 'other' for a day that is none of
 * them, none where there is no day. */
export function dayPills(kind: PickKind, { min, max }: Bounds, today: Day, value: Day | null) {
  const named: Quick[] = NEAR[kind]
    .map(({ key, by }) => ({ key, day: moved(today, by) }))
    .filter(({ day }) => (min === undefined || day >= min) && (max === undefined || day <= max));
  const filled = value ? (named.find(({ day }) => day === value)?.key ?? 'other') : null;
  return { named, filled };
}

/** "Today" and "tomorrow" where the bounds allow each; a box that takes no day after today says "yesterday" for
 * tomorrow; a box with no bounds says "today" alone. */
export function quickDays({ min, max }: Bounds, today: Day): Quick[] {
  const second: Quick | null =
    min === undefined && max === undefined
      ? null
      : max !== undefined && max <= today
        ? { key: 'yesterday', day: moved(today, -1) }
        : { key: 'tomorrow', day: moved(today, 1) };
  const all: Quick[] = [{ key: 'today', day: today }, ...(second ? [second] : [])];
  return all.filter(
    ({ day }) => (min === undefined || day >= min) && (max === undefined || day <= max),
  );
}
