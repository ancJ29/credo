import { addDays, NOTE_MAX, type PickCell, vietnamAt, vietnamDay } from '@credo/shared';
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
  lines: { code: string; quantity: number; cells: Cell[] }[];
  /** The note where the figures are not picked on the lines: the remark, then each line's figures in words. */
  note: string;
  /** The remark alone, where it has one. */
  remark?: string;
  /** The day the order says it is meant for, where the entry's orders say one. */
  promised?: string;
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
  /** The values of the company's own fields on it and on its note, and the note left for its driver. */
  extra?: Record<string, unknown>;
  noteExtra?: Record<string, unknown>;
  driverNote?: string;
  /** A ready order alone (`readyOrders`): the carrier it is sent with in place of a driver. */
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

/** The instant so many minutes of working time after another. */
export const worked = (from: number, minutes: number) => atWork(workOf(from) + minutes);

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

/** A line's figure for one colour and size; either is empty where the product has none. */
export type Cell = { colour: string; size: string; quantity: number };

const orNone = (values: string[]) => (values.length === 0 ? [''] : values);

/** The figures of a line with no quantities of the entry's: one or two colours, one to three sizes, the units falling
 * anywhere; the quantity is at least six (two colours by three sizes). */
function scattered(next: Random, product: DayProduct, quantity: number): Cell[] {
  const pick = (values: string[], most: number) =>
    values.length === 0 ? [''] : some(next, values, whole(next, 1, most));
  const colours = pick(product.colours, 2);
  const sizes = pick(product.sizes, 3);
  const figures = Array<number>(colours.length * sizes.length).fill(1);
  for (let left = figures.length; left < quantity; left += 1) {
    figures[whole(next, 0, figures.length - 1)] += 1;
  }
  return colours.flatMap((colour, at) =>
    sizes.map((size, of) => ({ colour, size, quantity: figures[at * sizes.length + of] })),
  );
}

/** The figures a wholesaler types are so many of these. */
const PACK = 5;

/** So many packs over so many places as evenly as they go, what is over going one at a time to the places named. */
function spread(packs: number, count: number, first: readonly number[]) {
  const figures = Array<number>(count).fill(Math.floor(packs / count));
  for (let at = 0; at < packs % count; at += 1) figures[first[at % first.length]] += 1;
  return figures;
}

/** The figures of a line as a size run, each a number of fives: two colours from twenty up, two to four sizes side by side
 * where there are fives enough, the middle sizes at least as large as the ends. The quantity is a multiple of five. */
function sizeRun(next: Random, product: DayProduct, quantity: number): Cell[] {
  const all = orNone(product.colours);
  const colours = some(next, all, whole(next, 1, quantity >= 20 ? Math.min(2, all.length) : 1));
  const shares = spread(quantity / PACK, colours.length, [...colours.keys()]);
  const sizes = orNone(product.sizes);
  const most = Math.min(sizes.length, 4, shares[shares.length - 1]);
  const count = whole(next, Math.min(2, most), most);
  const from = whole(next, 0, sizes.length - count);
  const run = sizes.slice(from, from + count);
  const places = [...run.keys()];
  const middles = places.slice(1, -1);
  return colours.flatMap((colour, of) =>
    spread(shares[of], count, middles.length > 0 ? middles : places).map((packs, at) => ({
      colour,
      size: run[at],
      quantity: packs * PACK,
    })),
  );
}

/** One line of the note: "AT-01 Đen: M 6, L 6; Trắng: L 12", or, where no size is to be said, "VO-01 Trắng: 10; Đen: 10". */
export function noteLine(code: string, cells: readonly Cell[], sized: boolean) {
  const colours = [...new Set(cells.map((cell) => cell.colour))];
  const parts = colours.map((colour) => {
    const figures = cells
      .filter((cell) => cell.colour === colour && cell.quantity > 0)
      .map((cell) => `${sized ? cell.size : ''} ${cell.quantity}`.trimStart());
    return `${colour === '' ? '' : `${colour}: `}${figures.join(', ')}`;
  });
  return `${code} ${parts.join('; ')}`;
}

/** A line's figures as its order asks them where the company picks both fields on it: a figure of 0 and an empty value
 * left out; no cells where nothing is left (a product with neither). */
export function askedCells(
  cells: readonly Cell[],
  { sizes, colours }: DemoDays['note'],
): { cells?: PickCell[] } {
  const asked = cells.flatMap(({ size, colour, quantity }) => {
    const of = {
      ...(size === '' ? {} : { [sizes]: size }),
      ...(colour === '' ? {} : { [colours]: colour }),
    };
    return quantity > 0 && Object.keys(of).length > 0 ? [{ of, quantity }] : [];
  });
  return asked.length === 0 ? {} : { cells: asked };
}

/** Which of the shares a number from 0 to 1 falls in. */
function shareOf(shares: readonly number[], at: number) {
  let left = at * shares.reduce((sum, share) => sum + share, 0);
  let found = 0;
  while (left >= shares[found]) left -= shares[found++];
  return found;
}

/** One of the values, each with its weight. */
const weighed = <T>(next: Random, values: readonly (readonly [T, number])[]) =>
  values[
    shareOf(
      values.map(([, weight]) => weight),
      next(),
    )
  ][0];

/** `count` of the values, one oftener as its weight is more, in the order they are listed. */
function someWeighed<T>(
  next: Random,
  values: readonly T[],
  weightOf: (value: T) => number,
  count: number,
) {
  const left = values.map((value, at) => [at, weightOf(value)] as const);
  const taken: number[] = [];
  while (taken.length < count && left.length > 0) {
    const at = weighed(
      next,
      left.map(([, weight], of) => [of, weight] as const),
    );
    taken.push(left.splice(at, 1)[0][0]);
  }
  return taken.sort((a, b) => a - b).map((at) => values[at]);
}

/** An order's lines: so many products, each with its quantity and its figures, written as one line of the note. */
function linesOf(
  next: Random,
  days: DemoDays,
  products: readonly DayProduct[],
  count: number,
  quantityFrom: [number, number],
) {
  const { quantities, popular } = days;
  const chosen = popular
    ? someWeighed(next, products, (product) => popular[product.code] ?? 1, count)
    : some(next, products, count);
  return chosen.map((product) => {
    const quantity = quantities ? weighed(next, quantities) : whole(next, ...quantityFrom);
    const cells = (quantities ? sizeRun : scattered)(next, product, quantity);
    const note = noteLine(product.code, cells, !quantities || product.sizes.length > 1);
    return { code: product.code, quantity, cells, note };
  });
}

/** The order's note: its remark, where it has one, on a line before its lines' figures. */
const noteOf = (lines: readonly { note: string }[], remark?: string) =>
  [...(remark === undefined ? [] : [remark]), lines.map((line) => line.note).join('. ')]
    .join('\n')
    .slice(0, NOTE_MAX);

/** An order's lines as the plan keeps them: the figures as cells beside the quantity. */
const planned = (lines: ReturnType<typeof linesOf>) =>
  lines.map(({ code, quantity, cells }) => ({ code, quantity, cells }));

/** The parcels a delivery's note says, where the entry says a parcel's pieces. */
export function parcelsOf(days: DemoDays, lines: readonly { quantity: number }[]) {
  if (!days.parcels) return {};
  const { field, pieces } = days.parcels;
  const all = lines.reduce((sum, line) => sum + line.quantity, 0);
  return { [field]: Math.max(1, Math.ceil(all / pieces)) };
}

/** Who writes an order of the day: by the entry's buyers, never one who has ordered that day already, and one who orders
 * only every so many days on their own day alone. Where nobody is left, anyone. */
function buyer(
  next: Random,
  { often, every }: NonNullable<DemoDays['buyers']>,
  day: string,
  customers: readonly string[],
  taken: ReadonlySet<string>,
) {
  const slots = Object.keys(every);
  const free = customers.filter((code) => !taken.has(code));
  const theirs = free.filter(
    (code) => !(code in every) || (dayNumber(day) + slots.indexOf(code)) % every[code] === 0,
  );
  const from = theirs.length > 0 ? theirs : customers;
  return weighed(
    next,
    from.map((code) => [code, often[code] ?? 1] as const),
  );
}

/** Where the entry says no buyers, the first eight customers order three times as often as the others. */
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
  taken: Set<string>,
  placed: ReadonlySet<string>,
): PlannedOrder {
  const often = Math.min(OFTEN, customers.length);
  const customer = days.buyers
    ? buyer(next, days.buyers, day, customers, taken)
    : customers[
        shareOf(
          [...customers.keys()].map((at) => (at < often ? 3 : 1)),
          next(),
        )
      ];
  taken.add(customer);
  const lines = linesOf(next, days, products, whole(next, 1, 4), [6, 60]);
  const made = atWork(dayNumber(day) * MINUTES + minute);
  // now and then an order waits as a draft until the next morning
  const confirmed =
    next() < 0.04
      ? atWork((dayNumber(day) + 1) * MINUTES + whole(next, 10, 70))
      : atWork(workOf(made) + whole(next, 3, 40));
  // drawn here where it shortens the lead; else further down, where it always was
  const hurried = days.urgentNextDay ? next() < 0.05 : undefined;
  const drawnLead = shareOf(days.lead, next()) + 1;
  const lead = hurried ? 1 : drawnLead;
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
  const atPlace = placed.has(customer);
  const { placeReasons } = days;
  const fitting = placeReasons
    ? reasons.fail.filter((reason) => placeReasons.includes(reason) === atPlace)
    : reasons.fail;
  const why =
    again && fate < CANCELLED + FAILED ? oneOf(fitting, (fate - CANCELLED) / FAILED) : undefined;
  const moved = again && !hurried && next() < 0.03 && why === undefined;
  const nextDay = deliveredOn(lead + 1);
  const urgent = hurried ?? next() < 0.05;
  // the draw of a choice no order makes any more, kept so that every order after it stays as it was accepted
  next();
  /** A value of the entry's, on its share of the orders. */
  const said = (of: { share: number; words: string[] } | undefined) =>
    of && next() < of.share ? oneOf(of.words, next()) : undefined;
  const remark = said(days.remarks?.order);
  const driverNote = said(days.remarks?.[atPlace ? 'place' : 'door']);
  const extra = Object.entries(days.orderFields ?? {}).map(
    ([key, values]) => [key, weighed(next, values)] as const,
  );
  const sentFor = addDays(day, lead);
  const noteExtra = parcelsOf(days, lines);
  return {
    day,
    customer,
    lines: planned(lines),
    note: noteOf(lines, remark),
    ...(remark === undefined ? {} : { remark }),
    ...(days.promised ? { promised: sentFor } : {}),
    ...(extra.length > 0 ? { extra: Object.fromEntries(extra) } : {}),
    ...(days.parcels ? { noteExtra } : {}),
    ...(driverNote === undefined ? {} : { driverNote }),
    urgent,
    made,
    confirmed,
    given,
    sentFor,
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
  /** The customers with a saved place of their own (a carrier's depot), where their goods go. */
  placed: ReadonlySet<string> = new Set(),
): PlannedOrder[] {
  const orders: PlannedOrder[] = [];
  for (let back = days.back - 1; back >= 0; back -= 1) {
    const day = addDays(today, -back);
    const next = random(day);
    const minutes = Array.from({ length: whole(next, ...days.perDay) }, () =>
      whole(next, 0, LAST_WRITTEN),
    ).sort((a, b) => a - b);
    const taken = new Set<string>();
    for (const [at, minute] of minutes.entries()) {
      const late = at === 0 && LATE.includes(back);
      orders.push(
        plannedOrder(next, days, day, minute, late, customers, products, reasons, taken, placed),
      );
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
    const lines = linesOf(next, days, products, whole(next, 1, 3), [6, 24]);
    const noteExtra = { ...one.delivery, ...parcelsOf(days, lines) };
    const made = vietnamAt(yesterday, READY_WRITTEN) + at * 60_000;
    const given = vietnamAt(yesterday, READY_GIVEN) + at * 60_000;
    return {
      day: yesterday,
      customer: one.customer,
      lines: planned(lines),
      note: noteOf(lines),
      ...(days.promised ? { promised: one.sentFor } : {}),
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
      ...(Object.keys(noteExtra).length > 0 ? { noteExtra } : {}),
      ...(one.driverNote === undefined ? {} : { driverNote: one.driverNote }),
      ...(one.carrier ? { carrier: one.carrier } : {}),
    };
  });
}

/** How far at least, in minutes of the clock, a second try's delivery falls from the minute the first one failed at. */
const APART = 30;

/** An order whose first delivery failed, delivered the next day at another minute than the failure, by a share drawn for it
 * already (who does its steps); any other order as it was. */
function atAnotherMinute(order: PlannedOrder): PlannedOrder {
  const { failed } = order;
  if (!failed) return order;
  const opening = (day: string) => vietnamAt(day, OPENS) + FIRST_DELIVERY * 60_000;
  const first = (failed.at - opening(vietnamDay(failed.at))) / 60_000;
  const shift = APART + Math.floor(order.helper * (DELIVERY_SPAN - 2 * APART));
  const minute = (first + shift) % (DELIVERY_SPAN + 1);
  return { ...order, delivered: opening(failed.sentFor) + minute * 60_000 };
}

/** The days an order's delivery notes stand on: none where it has no note; the day given for, and the day delivered where
 * that is another (moved, or given again). */
const noteDays = (order: PlannedOrder) => {
  if (order.cancelled || order.carrier) return [];
  return order.late ? [order.sentFor] : [order.sentFor, vietnamDay(order.delivered)];
};

/**
 * The planned orders and the ready ones as the shop sends them, nothing drawn anew: one customer's notes of one day go to one
 * driver (a ready order's where there is one, else the first written's), days joined by an order whose notes stand on both;
 * and a delivery that failed is not made at the same minute the next day.
 */
export function asSent(
  plan: readonly PlannedOrder[],
  ready: readonly PlannedOrder[],
): PlannedOrder[] {
  const joined = new Map<string, string>();
  const rootOf = (key: string): string => {
    const up = joined.get(key);
    return up === undefined ? key : rootOf(up);
  };
  const keysOf = (order: PlannedOrder) => noteDays(order).map((day) => `${order.customer} ${day}`);
  for (const order of [...plan, ...ready]) {
    const [first, ...others] = keysOf(order);
    for (const other of others) {
      const [root, joining] = [rootOf(first), rootOf(other)];
      if (root !== joining) joined.set(joining, root);
    }
  }
  const drivers = new Map<string, number>();
  for (const order of [...ready, ...plan]) {
    const [key] = keysOf(order);
    if (key !== undefined && !drivers.has(rootOf(key))) drivers.set(rootOf(key), order.driver);
  }
  return [...plan, ...ready].map((order) => {
    const [key] = keysOf(order);
    const sent = atAnotherMinute(order);
    return key === undefined ? sent : { ...sent, driver: drivers.get(rootOf(key))! };
  });
}
