import { addDays } from '@credo/shared';

import { fateOfSlot, OPEN_SLOTS, type OpenStep, UNGIVEN_SLOTS } from './demo-status';

/**
 * The days around today of the local copy's demo company: sales orders made on each day from
 * `PAST_DAYS` before today to today, the delivery requests made for them, and orders confirmed with
 * deliveries planned on the next `AHEAD_DAYS`. Pure and fixed by the day alone (the same today gives
 * the same list), so `pnpm local up` twice on one day makes one story. Nothing here is read by the
 * fake or the walks: their story is `DEMO_ORDERS`, at its own fixed week.
 */
export const PAST_DAYS = 14;
export const AHEAD_DAYS = 7;

/** What became of an order: delivered, still waiting to be, taken as a draft only, cancelled whole,
 * or its request cancelled while the order stands (sent again later, in life). */
export type DayKind =
  'delivered' | 'waiting' | 'ungiven' | 'draft' | 'order-cancelled' | 'request-cancelled';

export type DaySpec = {
  /** The day the order was made, and the Vietnam time of it (07:00 or later, so the server's day is the same). */
  day: string;
  time: string;
  customer: string;
  lines: [string, number][];
  kind: DayKind;
  /** The driver by code, and the day the request is for: none for a draft. */
  driver?: string;
  sentFor?: string;
  /** The Vietnam time its driver delivered it, on `sentFor`, for a delivered one. */
  deliveredAt?: string;
  /** The step an open order stands at (waiting, or not yet given): left out, the order is made, sent and ends as its kind says. */
  status?: OpenStep;
  /** Marked "Gấp". */
  urgent?: true;
};

const CUSTOMERS = ['KH-001', 'KH-002', 'KH-003', 'KH-004', 'KH-005', 'KH-006'];
const DRIVERS = ['EMP-0005', 'EMP-0006'];
/** A basket per product code: the quantities a small building-materials shop sells in one order. */
const BASKET: Record<string, readonly number[]> = {
  'VT-001': [10, 20, 30, 40, 50, 60, 100],
  'VT-002': [2, 3, 5, 8],
  'VT-003': [3, 4, 5, 6],
  'VT-004': [2, 3, 4, 6],
  'VT-005': [1, 2, 3, 5],
  'VT-006': [1, 2, 3, 4],
};
const PRODUCTS = Object.keys(BASKET);

/** A small fixed-seed random stream: the same text gives the same numbers. */
function streamOf(text: string) {
  let state = 2166136261;
  for (const char of text) state = Math.imul(state ^ char.charCodeAt(0), 16777619) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pad = (n: number) => String(n).padStart(2, '0');
const timeOf = (minutes: number) => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
const minutesOf = (time: string) => {
  const [hour, minute] = time.split(':').map(Number) as [number, number];
  return hour * 60 + minute;
};
/** 0 for Sunday: the weekday of a calendar day. */
const weekdayOf = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay();

/** What one day's order takes: one to three products, some of them twice a basket. */
function linesOf(next: () => number): [string, number][] {
  const count = 1 + Math.floor(next() * 3);
  const codes = [...PRODUCTS].sort(() => next() - 0.5).slice(0, count);
  return codes.map((code) => {
    const sizes = BASKET[code];
    return [code, sizes[Math.floor(next() * sizes.length)]];
  });
}

/** A fee line is added to about a fifth of the orders: the delivery by the trip. */
const withFee = (lines: [string, number][], next: () => number): [string, number][] =>
  next() < 0.2 ? [...lines, ['DV-001', 1]] : lines;

/** How many orders a day holds: three to eight on a weekday, three to five on a Saturday, one or two on a Sunday. */
function countOf(day: string, next: () => number) {
  const weekday = weekdayOf(day);
  if (weekday === 0) return 1 + Math.floor(next() * 2);
  if (weekday === 6) return 3 + Math.floor(next() * 3);
  return 3 + Math.floor(next() * 6);
}

/** The orders of one past day, in the order they were made. */
function pastDay(day: string, today: string): DaySpec[] {
  const next = streamOf(day);
  const count = countOf(day, next);
  const times = Array.from({ length: count }, () => 435 + Math.floor(next() * 540)).sort(
    (a, b) => a - b,
  ); // 07:15 to 16:15
  return times.map((at, index): DaySpec => {
    const customer = CUSTOMERS[Math.floor(next() * CUSTOMERS.length)];
    const lines = withFee(linesOf(next), next);
    const driver = DRIVERS[(index + Math.floor(next() * 2)) % DRIVERS.length];
    const base = { day, time: timeOf(at), customer, lines };
    const roll = next();
    if (roll < 0.06) return { ...base, kind: 'draft' };
    // After 13:30, or on a Sunday, the request is for the next day: nobody leaves late.
    const nextDay = at > 810 || weekdayOf(day) === 0 || next() < 0.25;
    const sentFor = nextDay ? addDays(day, 1) : day;
    const kind: DayKind =
      roll < 0.12
        ? 'order-cancelled'
        : roll < 0.15
          ? 'request-cancelled'
          : sentFor < today
            ? 'delivered'
            : 'waiting';
    const deliveredAt =
      kind === 'delivered'
        ? timeOf(
            nextDay
              ? 510 + Math.floor(next() * 480)
              : Math.min(at + 60 + Math.floor(next() * 120), 1020),
          )
        : undefined;
    return { ...base, kind, driver, sentFor, ...(deliveredAt ? { deliveredAt } : {}) };
  });
}

/** Today's orders: two delivered early, two waiting for the day, a draft, and one for tomorrow. */
function todayDay(today: string): DaySpec[] {
  const next = streamOf(today);
  const make = (time: string, extra: Partial<DaySpec>): DaySpec => ({
    day: today,
    time,
    customer: CUSTOMERS[Math.floor(next() * CUSTOMERS.length)],
    lines: withFee(linesOf(next), next),
    kind: 'waiting',
    ...extra,
  });
  return [
    make('07:30', { kind: 'delivered', driver: 'EMP-0005', sentFor: today, deliveredAt: '09:15' }),
    make('08:10', { kind: 'delivered', driver: 'EMP-0006', sentFor: today, deliveredAt: '10:20' }),
    make('09:00', { driver: 'EMP-0005', sentFor: today }),
    make('09:40', { driver: 'EMP-0006', sentFor: today }),
    make('10:25', { kind: 'draft' }),
    make('11:10', { driver: 'EMP-0005', sentFor: addDays(today, 1) }),
  ];
}

/** Orders confirmed with deliveries on each of the next seven days, made yesterday and today. */
function ahead(today: string): DaySpec[] {
  const next = streamOf(`${today}+`);
  const yesterday = addDays(today, -1);
  const made = [
    [yesterday, '15:20', 2],
    [yesterday, '16:05', 3],
    [yesterday, '16:40', 4],
    [today, '08:50', 2],
    [today, '10:00', 5],
    [today, '10:45', 6],
    [today, '11:40', 7],
    [today, '12:15', 3],
  ] as const;
  return made.map(([day, time, offset], index): DaySpec => ({
    day,
    time,
    customer: CUSTOMERS[Math.floor(next() * CUSTOMERS.length)],
    lines: withFee(linesOf(next), next),
    kind: 'waiting',
    driver: DRIVERS[index % DRIVERS.length],
    sentFor: addDays(today, offset),
  }));
}

/** Orders made and left at Mới, Đã xác nhận or Có hàng with no delivery note yet, so "Tạo phiếu giao" is offered on them. */
function ungiven(today: string): DaySpec[] {
  const next = streamOf(`${today}-ungiven`);
  const made = [
    [today, '08:20'],
    [today, '09:20'],
    [today, '11:40'],
    [addDays(today, -1), '09:10'],
    [addDays(today, -1), '10:30'],
    [addDays(today, -1), '13:15'],
    [addDays(today, -2), '09:45'],
    [addDays(today, -2), '11:20'],
    [addDays(today, -2), '14:05'],
  ] as const;
  return made.map(([day, time], index): DaySpec => {
    const fate = fateOfSlot(index)!;
    return {
      day,
      time,
      customer: CUSTOMERS[Math.floor(next() * CUSTOMERS.length)],
      lines: withFee(linesOf(next), next),
      kind: 'ungiven',
      status: fate.status,
      ...(fate.urgent ? { urgent: true as const } : {}),
    };
  });
}

/** Two more drafts and two more cancelled orders on the last days, so every status shows at least twice. */
function endings(today: string): DaySpec[] {
  const next = streamOf(`${today}-endings`);
  const make = (day: string, time: string, extra: Partial<DaySpec>): DaySpec => ({
    day,
    time,
    customer: CUSTOMERS[Math.floor(next() * CUSTOMERS.length)],
    lines: withFee(linesOf(next), next),
    kind: 'draft',
    ...extra,
  });
  const yesterday = addDays(today, -1);
  return [
    make(yesterday, '12:05', {}),
    make(today, '12:30', {}),
    make(yesterday, '11:30', { kind: 'order-cancelled', driver: 'EMP-0005', sentFor: yesterday }),
    make(addDays(today, -2), '10:50', {
      kind: 'order-cancelled',
      driver: 'EMP-0006',
      sentFor: addDays(today, -2),
    }),
  ];
}

/** Every order of the days around `today`, oldest first and, within a day, in the order made. */
export function daysAround(today: string): DaySpec[] {
  const past = Array.from({ length: PAST_DAYS }, (_, back) =>
    pastDay(addDays(today, back - PAST_DAYS), today),
  ).flat();
  const yesterday = addDays(today, -1);
  // the last two of yesterday go out today, as a day's late orders do
  const late = past.filter((one) => one.day === yesterday && one.kind === 'delivered').slice(-2);
  for (const one of late) {
    one.kind = 'waiting';
    one.sentFor = today;
    delete one.deliveredAt;
  }
  // two earlier deliveries that were not made on their day: waiting still, "Trễ"
  for (const back of [2, 3]) {
    const one = past.find(
      (spec) =>
        spec.day === addDays(today, -back) && spec.kind === 'delivered' && spec.sentFor! < today,
    );
    if (one) {
      one.kind = 'waiting';
      delete one.deliveredAt;
    }
  }
  const rest = [...todayDay(today), ...ahead(today), ...ungiven(today), ...endings(today)];
  // today's and the day before's are put in the order they were made
  const byTime = (a: DaySpec, b: DaySpec) =>
    a.day.localeCompare(b.day) || minutesOf(a.time) - minutesOf(b.time);
  const all = [...past, ...rest].sort(byTime);
  // each order still waiting stands at a step of the default flow, by the rule ridge's copies read too
  let at = 0;
  for (const one of all) {
    if (one.kind !== 'waiting') continue;
    const fate = fateOfSlot(UNGIVEN_START + (at % OPEN_COUNT));
    at += 1;
    if (!fate) continue;
    one.status = fate.status;
    if (fate.urgent && one.day >= addDays(today, -1)) one.urgent = true;
  }
  return all;
}

/** The first slot of the given, waiting orders, and how many there are. */
const UNGIVEN_START = UNGIVEN_SLOTS;
const OPEN_COUNT = OPEN_SLOTS - UNGIVEN_SLOTS;

/** The days whose drivers' days are closed: every day with a request, before today. */
export const closedDays = (specs: readonly DaySpec[], today: string): string[] =>
  [...new Set(specs.flatMap((one) => (one.sentFor ? [one.sentFor] : [])))]
    .filter((day) => day < today)
    .sort();
