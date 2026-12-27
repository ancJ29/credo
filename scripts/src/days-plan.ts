import { addDays, NOTE_MAX, vietnamAt, vietnamDay } from '@credo/shared';
import type { DemoKind, ReadyOrder } from '@credo/shared/demo-kinds';

/**
 * The orders of a shop's last days, as a kind's entry says its days look (`DemoKind.days`). Pure and fixed by the day alone: the
 * same day, entry, customers and products give the same list. Every time is inside working hours, each act after the one it
 * follows; what is later than the moment of a run is left to the maker (`days-make.ts`).
 */
export type DemoDays = NonNullable<DemoKind['days']>;

/** A product as a line's note is written from: its code and the values of the two fields the entry names. */
export type DayProduct = { code: string; sizes: string[]; colours: string[] };

export type PlannedOrder = {
  /** The day it was written. */
  day: string;
  customer: string;
  lines: { code: string; quantity: number }[];
  note: string;
  urgent: boolean;
  made: number;
  confirmed: number;
  /** When it is given to a driver, and the delivery day said then. */
  given: number;
  sentFor: string;
  /** When its driver delivers it; a late one is never delivered. */
  delivered: number;
  late: boolean;
  cancelled?: { at: number; reason?: string };
  /** The first try its driver could not make, on the day said at the give; it is given again for the next day, and delivered then. */
  failed?: { at: number; reason: string; again: number; sentFor: string };
  /** The delivery day moved, once, to the day it is delivered. */
  moved?: number;
  /** Whether a second picture, of the packed goods, goes with the delivery's slip. */
  packs: boolean;
  /** Who writes it, who does the steps after, and who drives it: each a share of the people there are, from 0 to 1. */
  writer: number;
  helper: number;
  driver: number;
  /** A ready order alone (`readyOrders`): the values of the company's own fields on it and on its note, the note left for
   * its driver, and the carrier it is sent with in place of a driver. */
  extra?: Record<string, unknown>;
  noteExtra?: Record<string, unknown>;
  driverNote?: string;
  carrier?: { name: string; code: string };
};

/** The working day, in Vietnam: its first minute and its length. */
const OPENS = '07:30';
const MINUTES = 11 * 60;
const DAY_MS = 24 * 60 * 60 * 1000;
/** The last minute after opening an order is written at (17:00). */
const LAST_WRITTEN = 570;
/** A delivery is made from 09:00 to 17:30. */
const FIRST_DELIVERY = 90;
const DELIVERY_SPAN = 510;

const dayNumber = (day: string) => Date.parse(day) / DAY_MS;

/** An instant as minutes of working time: the nights count for nothing. */
const workOf = (at: number) => {
  const day = vietnamDay(at);
  const into = (at - vietnamAt(day, OPENS)) / 60_000;
  return dayNumber(day) * MINUTES + Math.min(Math.max(into, 0), MINUTES);
};
/** The instant at so many working minutes. */
const atWork = (work: number) => {
  const day = Math.floor(work / MINUTES);
  const date = new Date(day * DAY_MS).toISOString().slice(0, 10);
  return Math.round(vietnamAt(date, OPENS) + (work - day * MINUTES) * 60_000);
};

/** The instant a share of the working time from one instant to another has passed. */
export const between = (from: number, to: number, share: number) =>
  atWork(workOf(from) + (workOf(to) - workOf(from)) * share);

/** Numbers from 0 to 1, the same run of them for the same word. */
function random(word: string) {
  let state = 2166136261;
  for (const letter of word) state = Math.imul(state ^ letter.charCodeAt(0), 16777619);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

type Random = ReturnType<typeof random>;

const whole = (next: Random, from: number, to: number) =>
  from + Math.floor(next() * (to - from + 1));

/** `count` of the values, in the order they are listed. */
function some<T>(next: Random, values: readonly T[], count: number): T[] {
  const left = values.map((_, at) => at);
  const taken: number[] = [];
  while (taken.length < count && left.length > 0) {
    taken.push(...left.splice(whole(next, 0, left.length - 1), 1));
  }
  return taken.sort((a, b) => a - b).map((at) => values[at]);
}

/** One line of the note: "AT-01 Đen: M 6, L 6; Trắng: L 12", the figures adding up to the quantity, which is at least six (two
 * colours by three sizes). */
export function noteLine(next: Random, product: DayProduct, quantity: number) {
  const orNone = (values: string[], most: number) =>
    values.length === 0 ? [''] : some(next, values, whole(next, 1, most));
  const colours = orNone(product.colours, 2);
  const sizes = orNone(product.sizes, 3);
  const figures = Array<number>(colours.length * sizes.length).fill(1);
  for (let left = figures.length; left < quantity; left += 1) {
    figures[whole(next, 0, figures.length - 1)] += 1;
  }
  const parts = colours.map((colour, at) => {
    const cells = sizes.map((size, of) => `${size} ${figures[at * sizes.length + of]}`.trimStart());
    return `${colour === '' ? '' : `${colour}: `}${cells.join(', ')}`;
  });
  return `${product.code} ${parts.join('; ')}`;
}

/** Which of the shares a number from 0 to 1 falls in. */
function shareOf(shares: readonly number[], at: number) {
  let left = at * shares.reduce((sum, share) => sum + share, 0);
  let found = 0;
  while (left >= shares[found]) left -= shares[found++];
  return found;
}

/** The first eight customers order three times as often as the others. */
const OFTEN = 8;
/** The company's own lists of reasons, an order's cancel and a delivery not made: an empty one gives none, and no delivery then fails. */
export type DayReasons = { cancel: readonly string[]; fail: readonly string[] };
/** Of the orders, the share cancelled, and the share whose first delivery could not be made. */
const CANCELLED = 0.03;
const FAILED = 0.03;
/** The days back whose first order is late: older than any lead, so its delivery day has passed. */
const LATE = [4, 5];

/** The value a share from 0 to 1 falls on; none of an empty list. */
const oneOf = (values: readonly string[], at: number): string | undefined =>
  values[Math.floor(at * values.length)];

function plannedOrder(
  next: Random,
  days: DemoDays,
  day: string,
  minute: number,
  late: boolean,
  customers: readonly string[],
  products: readonly DayProduct[],
  reasons: DayReasons,
): PlannedOrder {
  const often = Math.min(OFTEN, customers.length);
  const customer =
    customers[
      shareOf(
        [...customers.keys()].map((at) => (at < often ? 3 : 1)),
        next(),
      )
    ];
  const lines = some(next, products, whole(next, 1, 4)).map((product) => {
    const quantity = whole(next, 6, 60);
    return { code: product.code, quantity, note: noteLine(next, product, quantity) };
  });
  const made = atWork(dayNumber(day) * MINUTES + minute);
  // now and then an order waits as a draft until the next morning
  const confirmed =
    next() < 0.04
      ? atWork((dayNumber(day) + 1) * MINUTES + whole(next, 10, 70))
      : atWork(workOf(made) + whole(next, 3, 40));
  const lead = shareOf(days.lead, next()) + 1;
  const deliveredOn = (after: number) =>
    atWork(dayNumber(addDays(day, after)) * MINUTES + FIRST_DELIVERY + minuteOf);
  const minuteOf = whole(next, 0, DELIVERY_SPAN);
  const delivered = deliveredOn(lead);
  const given = between(confirmed, delivered, 0.4 + next() * 0.3);
  const fate = next();
  const cancelled =
    !late && fate < CANCELLED
      ? { at: between(confirmed, given, 0.6), reason: oneOf(reasons.cancel, next()) }
      : undefined;
  const again = !late && !cancelled && lead < days.lead.length;
  // which reason is read off the same number, so a shop with no such list has the same orders otherwise
  const why =
    again && fate < CANCELLED + FAILED
      ? oneOf(reasons.fail, (fate - CANCELLED) / FAILED)
      : undefined;
  const moved = again && next() < 0.03 && why === undefined;
  const nextDay = deliveredOn(lead + 1);
  const urgent = next() < 0.05;
  // the draw of a choice no order makes any more, kept so that every order after it stays as it was accepted
  next();
  return {
    day,
    customer,
    lines: lines.map(({ code, quantity }) => ({ code, quantity })),
    note: lines
      .map((line) => line.note)
      .join('. ')
      .slice(0, NOTE_MAX),
    urgent,
    made,
    confirmed,
    given,
    sentFor: addDays(day, lead),
    delivered: moved || why !== undefined ? nextDay : delivered,
    late,
    ...(cancelled ? { cancelled } : {}),
    ...(why === undefined
      ? {}
      : {
          failed: {
            at: delivered,
            reason: why,
            again: between(delivered, nextDay, 0.1),
            sentFor: addDays(day, lead + 1),
          },
        }),
    ...(moved ? { moved: between(given, delivered, 0.5) } : {}),
    packs: next() < 1 / 3,
    writer: next(),
    helper: next(),
    driver: next(),
  };
}

/** The orders of the `days.back` days that end `today`, in the order they were written. */
export function planDays(
  today: string,
  days: DemoDays,
  customers: readonly string[],
  products: readonly DayProduct[],
  reasons: DayReasons,
): PlannedOrder[] {
  const orders: PlannedOrder[] = [];
  for (let back = days.back - 1; back >= 0; back -= 1) {
    const day = addDays(today, -back);
    const next = random(day);
    const minutes = Array.from({ length: whole(next, ...days.perDay) }, () =>
      whole(next, 0, LAST_WRITTEN),
    ).sort((a, b) => a - b);
    for (const [at, minute] of minutes.entries()) {
      const late = at === 0 && LATE.includes(back);
      orders.push(plannedOrder(next, days, day, minute, late, customers, products, reasons));
    }
  }
  return orders;
}

/** When the first ready order is written, after the day's last planned one, and when the first is given, after every
 * planned give; the next follow a minute apart. */
const READY_WRITTEN = '17:01';
const READY_GIVEN = '18:31';
/** How long after it is written a ready order is confirmed, in minutes. */
const READY_CONFIRMED = 15;

/**
 * The orders a kind's `ready` says, beside the planned ones, which they leave as they are: all written yesterday after the
 * day's last and given after every give, never set off. The notes of today and of the next day each go to the one of
 * `drivers` people who holds the fewest planned notes of that day; the carried order leaves with its carrier in place of a
 * driver. None for a kind that says nothing of them.
 */
export function readyOrders(
  today: string,
  days: DemoDays,
  plan: readonly PlannedOrder[],
  products: readonly DayProduct[],
  drivers: number,
): PlannedOrder[] {
  const { ready } = days;
  if (!ready) return [];
  const yesterday = addDays(today, -1);
  const next = random(`ready ${today}`);
  const fewest = (day: string) => {
    const held = Array<number>(drivers).fill(0);
    for (const order of plan) {
      if (order.cancelled) continue;
      // a delivery that could not be made is given again for the day after
      if (order.sentFor === day || order.failed?.sentFor === day) {
        held[Math.floor(order.driver * drivers)] += 1;
      }
    }
    return (held.indexOf(Math.min(...held)) + 0.5) / drivers;
  };
  const asked: (ReadyOrder & {
    sentFor: string;
    driver: number;
    carrier?: PlannedOrder['carrier'];
  })[] = [today, addDays(today, 1)].flatMap((sentFor, at) => {
    const driver = fewest(sentFor);
    return ready[at === 0 ? 'today' : 'next'].map((one) => ({ ...one, sentFor, driver }));
  });
  if (ready.carried) {
    const { customer, carrier, code, order } = ready.carried;
    asked.push({
      customer,
      sentFor: today,
      driver: 0,
      carrier: { name: carrier, code },
      ...(order ? { order } : {}),
    });
  }
  return asked.map((one, at) => {
    const lines = some(next, products, whole(next, 1, 3)).map((product) => {
      const quantity = whole(next, 6, 24);
      return { code: product.code, quantity, note: noteLine(next, product, quantity) };
    });
    const made = vietnamAt(yesterday, READY_WRITTEN) + at * 60_000;
    const given = vietnamAt(yesterday, READY_GIVEN) + at * 60_000;
    return {
      day: yesterday,
      customer: one.customer,
      lines: lines.map(({ code, quantity }) => ({ code, quantity })),
      note: lines
        .map((line) => line.note)
        .join('. ')
        .slice(0, NOTE_MAX),
      urgent: one.urgent === true,
      made,
      confirmed: made + READY_CONFIRMED * 60_000,
      given,
      sentFor: one.sentFor,
      delivered: given,
      // never set off or delivered, as a late one is not
      late: true,
      packs: false,
      writer: next(),
      helper: next(),
      driver: one.driver,
      ...(one.order ? { extra: one.order } : {}),
      ...(one.delivery ? { noteExtra: one.delivery } : {}),
      ...(one.driverNote === undefined ? {} : { driverNote: one.driverNote }),
      ...(one.carrier ? { carrier: one.carrier } : {}),
    };
  });
}
