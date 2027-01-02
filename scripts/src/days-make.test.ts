import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildApp } from '@credo/bff';
import { clientOf, type RunningAudit, startAudit } from '@credo/bff/tests/audit';
import { buildAudit } from '@credo/bff/tests/build';
import { memoryStorage } from '@credo/bff/tests/memory-storage';
import {
  addDays,
  AUTH_HEADER,
  BARE_FLOW,
  CLIENT_HEADER,
  COPIES_ROUTE,
  type ConfigDoc,
  type CopiesReply,
  copyRoute,
  customerPlaces,
  dayCopy,
  type DeliveryPhotoReply,
  type DeliveryRequest,
  deliveryRoutes,
  DEVICE_HEADER,
  flowOfLine,
  madeOn,
  type Order,
  type OrderAct,
  type Line,
  orderRoutes,
  pointOf,
  ROOT_ACTOR,
  ROUTES,
  type SessionReply,
  shownStatusOf,
  storedDeliveriesSchema,
  storedOrdersSchema,
  type ListSetupDoc,
  vietnamAt,
  vietnamDay,
} from '@credo/shared';
import { DEMO_KINDS } from '@credo/shared/demo-kinds';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeDays, ownSteps, standsOf } from './days-make';
import { type DemoDays, planDays } from './days-plan';
import { LOCAL_ROOT_PASSWORD, setUpShops } from './local-companies';
import { createPhotoStore } from './running/photo-store';

const KIND = DEMO_KINDS.find((kind) => kind.key === 'sportswear')!;
const WHOLE = KIND.days!;
const STEPS = KIND.flow;
/** A week and a day of ten orders: long enough for every case the plan holds. */
const DAYS: DemoDays = { ...WHOLE, back: 8, perDay: [10, 10] };
const TODAY = '2026-12-25';
const NOW = vietnamAt(TODAY, '15:00');
const SHOP = {
  code: 'mot-thu',
  name: 'Tiệm Thử',
  kind: KIND.key,
  owner: { name: 'Chủ', code: 'CHU' },
};

let dir: string;
let audit: RunningAudit;
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'credo-days-'));
  await buildAudit(join(dir, 'audit'));
  audit = await startAudit(join(dir, 'audit'));
}, 120_000);
afterAll(async () => {
  await audit.stop();
  await rm(dir, { recursive: true, force: true });
});

let store: ReturnType<typeof memoryStorage>;
let app: ReturnType<typeof buildApp>;
let origin: string;
const photos = createPhotoStore({ keyId: 'k', secret: 's', allowedOrigin: () => '' });
const sink = () => ({ store: photos.settingsAt(1), keep: photos.keep });

beforeEach(async () => {
  // `up` makes the days at the machine's clock: it stands where `read` looks for them, the timers left running
  vi.useFakeTimers({ toFake: ['Date'], now: NOW });
  store = memoryStorage();
  app = buildApp({
    storage: store.storage,
    now: () => NOW,
    origin: 'http://localhost',
    serviceKey: 'a test',
    logger: false,
    activity: clientOf(audit),
    photoStore: sink().store,
  });
  await app.listen({ port: 0, host: '127.0.0.1' });
  origin = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
});
afterEach(async () => {
  KIND.days = WHOLE;
  KIND.flow = STEPS;
  await app.close();
  vi.useRealTimers();
});

/** A start of the copy over the shop, its days made where `days` says so. */
async function up(days: boolean, made: Record<string, string> = {}, keep = sink().keep) {
  const path = join(dir, 'shops.json');
  await writeFile(path, JSON.stringify([SHOP]));
  let noted = made;
  const lines = await setUpShops({
    storage: store.storage,
    path,
    origin,
    made,
    note: (now) => {
      noted = now;
      return Promise.resolve();
    },
    ...(days ? { days: { activity: clientOf(audit), photos: { ...sink(), keep } } } : {}),
  });
  return { lines, made: noted };
}

async function asRoot() {
  const headers = { [CLIENT_HEADER]: SHOP.code, [DEVICE_HEADER]: 'device-test-0001' };
  const signed = await app.inject({
    method: 'POST',
    url: ROUTES.signIn,
    headers,
    payload: { name: 'root', password: LOCAL_ROOT_PASSWORD },
  });
  const held = { ...headers, [AUTH_HEADER]: signed.json<SessionReply>().authId };
  return async <T>(method: 'GET' | 'POST' | 'PUT', url: string, payload?: object) => {
    const reply = await app.inject({ method, url, headers: held, payload });
    expect(reply.statusCode, url).toBeLessThan(300);
    return reply.json<T>();
  };
}

/** The orders and delivery notes of the last days, as their copies are sent. */
async function read() {
  const call = await asRoot();
  const orders: Order[] = [];
  const notes: DeliveryRequest[] = [];
  for (let back = 0; back < DAYS.back + 1; back += 1) {
    const day = addDays(TODAY, -back);
    const reply = await call<CopiesReply>('POST', COPIES_ROUTE, {
      held: { [dayCopy('orders', day)]: '', [dayCopy('deliveries', day)]: '' },
    });
    const moved = (kind: 'orders' | 'deliveries') => reply.moved[dayCopy(kind, day)]?.data;
    const ordered = moved('orders');
    if (ordered) orders.push(...storedOrdersSchema.parse(ordered).records.map((one) => one.record));
    const sent = moved('deliveries');
    if (sent) notes.push(...storedDeliveriesSchema.parse(sent).records.map((one) => one.record));
  }
  const history = async (order: Order) =>
    (await call<{ lines: OrderAct[] }>('GET', orderRoutes.history(order.id))).lines.reverse();
  return { call, orders, notes, history };
}

const make = (
  days: DemoDays,
  keep = sink().keep,
  watch?: Parameters<typeof makeDays>[0]['watch'],
) =>
  makeDays({
    storage: store.storage,
    code: SHOP.code,
    password: LOCAL_ROOT_PASSWORD,
    days,
    now: NOW,
    activity: clientOf(audit),
    photos: { ...sink(), keep },
    watch,
  });

describe('the days of a shop, made through the product’s own back end', () => {
  it('writes the orders of its days, each with the history of who did what and when', async () => {
    await up(false);

    const made = await make(DAYS);

    const { call, orders, notes, history } = await read();
    expect(orders).toHaveLength(made);
    // ten planned a day, and the entry's ready orders beside them
    expect(made).toBeGreaterThan(81);
    expect(made).toBeLessThanOrEqual(91);
    const states = new Set(orders.map((order) => order.state));
    expect([...states]).toEqual(expect.arrayContaining(['cancelled', 'confirmed', 'fulfilled']));
    expect(orders.some((order) => order.urgent)).toBe(true);
    // the kind picks sizes and colours: every line says its own, adding up, and no note writes a figure for a code
    for (const line of orders.flatMap((order) => order.lines)) {
      const cells = line.picks!.cells;
      expect(cells.reduce((all, cell) => all + cell.quantity, 0)).toBe(line.quantity);
    }
    for (const order of orders) expect(order.note ?? '').not.toContain(order.lines[0].code);

    // the history of one order delivered, by the product's own route: the staff, then the driver, at the times planned
    const customers = WHOLE.customers.length + KIND.customers.records.length;
    // delivered whole: one delivered in part waits for the rest
    const whole = orders.filter((one) => one.state === 'fulfilled').map((one) => one.id);
    const note = notes.find((one) => one.state === 'delivered' && whole.includes(one.order.id))!;
    const order = orders.find((one) => one.id === note.order.id)!;
    const lines = await history(order);
    expect(lines.map((line) => line.action)).toEqual([
      'order.create',
      'order.confirm',
      'order.status',
      // the goods counted, all there
      'order.count',
      'order.status',
      'order.send',
      // the driver's "Bắt đầu giao" and "Đã giao": each the press's own line and the rule's
      'delivery.status',
      'delivery.status',
      'delivery.deliver',
      'delivery.deliver',
    ]);
    const staff = KIND.staff.people.filter((one) => one.department === 'Nhân viên');
    // the staff write, confirm, take the path's steps and give; the driver starts and delivers
    for (const line of lines.slice(0, 6)) expect(staff.map((one) => one.name)).toContain(line.by);
    expect(lines.slice(2, 5).map((line) => line.status)).toEqual(['found', 'counted', 'prepared']);
    expect(lines[5].to).toBe(note.driver.name);
    expect(lines.slice(6).map((line) => line.by)).toEqual(Array(4).fill(note.driver.name));
    expect(lines.slice(6, 8).map((line) => line.status)).toContain('left');
    expect(Date.parse(lines[9].at)).toBe(note.deliveredAt);
    // some of the last two days' orders wait for their goods, at the step beside the path, and nothing older does
    const waiting = orders.filter((one) => one.status === 'awaited');
    expect(waiting.length).toBeGreaterThan(0);
    expect(waiting.every((one) => one.day >= addDays(TODAY, -1) && !one.request)).toBe(true);
    const times = lines.map((line) => Date.parse(line.at));
    expect(times).toEqual([...times].sort((a, b) => a - b));
    expect(times.at(-1)!).toBeLessThanOrEqual(NOW);
    const planned = planDays(
      TODAY,
      DAYS,
      Array.from({ length: customers }, (_, at) => `KH-${String(at + 1).padStart(3, '0')}`),
      (
        await call<{
          data: { records: { record: { code: string; extra: Record<string, string[]> } }[] };
        }>('GET', '/api/copies/products')
      ).data.records.map(({ record }) => ({
        code: record.code,
        sizes: record.extra.size,
        colours: record.extra.colour,
      })),
      { cancel: KIND.settings.cancelReasons!, fail: KIND.settings.failReasons! },
      new Set(
        [...KIND.customers.records, ...WHOLE.customers]
          .filter((one) => one.extra['addresses'] !== undefined)
          .map((one) => one.code),
      ),
    );
    expect(planned.map((one) => one.made)).toContain(Date.parse(lines[0].at));
    expect(lines.every((line) => line.by !== null && line.by !== ROOT_ACTOR)).toBe(true);

    // every delivered note has its slip, some the packed goods too, each said taken by its driver as they delivered
    const delivered = notes.filter((one) => one.state === 'delivered');
    let both = 0;
    for (const one of delivered) {
      const { photos: held } = await call<{
        photos: { taken: { by: string; at: number } }[];
      }>('GET', deliveryRoutes.photo(one.id));
      expect([1, 2]).toContain(held.length);
      both += held.length - 1;
      for (const { taken } of held) {
        // the line the app draws beside a photo
        expect(taken.by).toBe(one.driver.name);
        expect(taken.at).toBe(one.deliveredAt);
      }
    }
    expect(both).toBeGreaterThan(0);
    expect(both).toBeLessThan(delivered.length);

    // a customer with a carrier's depot is always delivered there, and every place a note goes to has its point
    const places = (one: DeliveryRequest) => customerPlaces(one.customer);
    const far = notes.filter((one) => {
      const record = [...KIND.customers.records, ...WHOLE.customers, WHOLE.ready!.customer].find(
        (customer) => customer.code === (one.customer as { code: string }).code,
      )!;
      return customerPlaces(record).length > 1;
    });
    const atDepot = far.filter((one) => places(one)[0].address.startsWith('Nhà xe'));
    expect(far.length).toBeGreaterThan(0);
    expect(atDepot).toHaveLength(far.length);
    const unpinned = notes.filter((one) => pointOf(one.customer.extra) === undefined);
    expect(new Set(unpinned.map((one) => (one.customer as { code: string }).code))).toEqual(
      new Set([WHOLE.ready!.customer.code]),
    );

    // a delivered note's photo says it was taken at the point the note goes to
    const pinned = delivered.find((one) => pointOf(one.customer.extra) !== undefined)!;
    const { photos: shown } = await call<DeliveryPhotoReply>(
      'GET',
      deliveryRoutes.photo(pinned.id),
    );
    expect(shown[0].taken!.place).toEqual(pointOf(pinned.customer.extra));

    // a delivery day moved once, and an order cancelled with its reason
    const acts = (await Promise.all(orders.map(history))).flat();
    expect(acts.filter((line) => line.action === 'delivery.day').length).toBeGreaterThan(0);
    expect(KIND.settings.cancelReasons).toContain(
      acts.find((line) => line.action === 'order.cancel')!.reason,
    );

    // a delivery its driver could not make says so with one of the shop's reasons, and its order is given again
    const failed = notes.filter((one) => one.failed);
    expect(failed.length).toBeGreaterThan(0);
    for (const one of failed) {
      expect(KIND.settings.failReasons).toContain(one.cancelReason);
      const again = notes.filter((other) => other.order.id === one.order.id);
      expect(again.length).toBeLessThanOrEqual(2);
      const lines = await history(orders.find((order) => order.id === one.order.id)!);
      expect(lines.find((line) => line.action === 'delivery.cancel')).toMatchObject({
        by: one.driver.name,
        reason: one.cancelReason,
      });
    }
    expect(
      failed.some((one) =>
        notes.some((other) => other.order.id === one.order.id && other.state === 'delivered'),
      ),
    ).toBe(true);
  }, 60_000);

  it('reads back from the product how each order came, the day promised, the parcels, the remarks and the drivers’ notes', async () => {
    await up(false);

    await make(DAYS);

    const { orders, notes } = await read();
    const planned = orders.filter((one) => one.deliverOn !== undefined);
    expect(planned).toHaveLength(orders.length);
    for (const order of orders) {
      expect(['zalo', 'phone', 'counter']).toContain(order.extra['channel']);
      // urgent goes the next day; the ready ones were written the evening before their day
      expect(order.deliverOn! > order.day).toBe(true);
    }
    for (const note of notes) {
      const order = orders.find((one) => one.id === note.order.id)!;
      const pieces = order.lines.reduce((all, line) => all + line.quantity, 0);
      expect(note.extra['parcels']).toBe(Math.max(1, Math.ceil(pieces / 60)));
    }
    // one door, one driver a day
    const doors = new Map<string, Set<string>>();
    for (const note of notes.filter((one) => one.state !== 'cancelled')) {
      const door = `${(note.customer as { code: string }).code} ${note.day}`;
      doors.set(door, (doors.get(door) ?? new Set()).add(note.driver.id));
    }
    for (const [door, drivers] of doors) expect(drivers.size, door).toBe(1);
    const { remarks } = WHOLE;
    const remarked = orders.filter((one) => one.note !== undefined);
    expect(remarked.length).toBeGreaterThan(0);
    for (const one of remarked) expect(remarks!.order.words).toContain(one.note);
    const left = notes.flatMap((one) => one.driverNote ?? []);
    // a ready order's own note is one of the door's words
    const drivers = [...remarks!.door.words, ...remarks!.place.words];
    expect(left.length).toBeGreaterThan(2);
    for (const one of left) expect(drivers).toContain(one);
    // a far customer's nhà xe says where the goods go on to
    const depots = notes.map((one) => String(one.customer.extra['address']));
    for (const address of depots.filter((one) => one.startsWith('Nhà xe'))) {
      expect(address).toMatch(/ \(gửi đi [^)]+\)$/);
    }
  }, 60_000);

  it('writes none of it for an entry that says none of the new parts', async () => {
    await up(false);
    const { back, perDay, lead, writers, drivers, note, customers } = DAYS;

    await make({ back, perDay, lead, writers, drivers, note, customers });

    const { orders, notes } = await read();
    for (const order of orders) {
      expect(order.deliverOn).toBeUndefined();
      expect(order.extra ?? {}).toEqual({});
      expect(order.note).toBeUndefined();
    }
    for (const one of notes) {
      expect([one.extra?.['parcels'], one.driverNote]).toEqual([undefined, undefined]);
    }
  }, 60_000);

  it('writes the figures in the note, and picks none, for a company that does not tick both fields', async () => {
    await up(false);
    const root = await asRoot();
    const { setup, version } = await root<ListSetupDoc>('GET', ROUTES.productSetup);
    const [size, colour] = setup.customFields;
    const { pickedOnOrder: _ticked, ...unticked } = colour;
    await root('PUT', ROUTES.productSetup, {
      setup: { customFields: [size, unticked] },
      version,
    });

    await make({ ...DAYS, back: 3 });

    const { orders } = await read();
    for (const order of orders) {
      for (const line of order.lines) expect(line).not.toHaveProperty('picks');
      expect(order.note).toContain(order.lines[0].code);
    }
  }, 60_000);

  it('cancels with no reason, and fails no delivery, for a company that keeps no lists of reasons', async () => {
    await up(false);
    const root = await asRoot();
    const { config, version } = await root<ConfigDoc>('GET', '/api/config');
    const { cancelReasons: _cancel, failReasons: _fail, ...without } = config;
    await root('PUT', '/api/config', { config: without, version });

    await make(DAYS);

    const { orders, notes } = await read();
    const cancelled = orders.filter((order) => order.state === 'cancelled');
    expect(cancelled.length).toBeGreaterThan(0);
    for (const order of cancelled) expect(order.cancelReason).toBeUndefined();
    expect(notes.length).toBeGreaterThan(0);
    for (const one of notes) expect(one.failed).toBeUndefined();
  }, 60_000);

  it('delivers to the first saved place where the company keeps no usual address', async () => {
    await up(false);
    const root = await asRoot();
    const { config, version } = await root<{ config: object; version: string }>(
      'GET',
      ROUTES.config,
    );
    await root('PUT', ROUTES.config, { config: { ...config, usualPlaces: false }, version });

    await make(DAYS);

    const { notes } = await read();
    const depots = notes.map((one) => String(one.customer.extra['address']));
    expect(depots.filter((one) => one.startsWith('Nhà xe')).length).toBeGreaterThan(0);
  }, 60_000);

  it('adds the ready orders after yesterday’s planned ones, given and waiting, one sent with its carrier, with the shop’s own fields and notes for the driver', async () => {
    await up(false);

    await make(DAYS);

    const { orders, notes, history } = await read();
    const yesterday = addDays(TODAY, -1);
    const code = (one: { customer: unknown }) => (one.customer as { code: string }).code;
    const { today, next, carried } = WHOLE.ready!;
    const late = vietnamAt(yesterday, '17:01');
    const written = await Promise.all(
      notes.map(async (one) => {
        const order = orders.find((other) => other.id === one.order.id)!;
        const at = Date.parse((await history(order))[0].at);
        return at >= late && at < vietnamAt(TODAY, '00:00');
      }),
    );
    const ready = notes.filter((_, at) => written[at]);
    expect(ready.map(code).sort()).toEqual([...today, ...next].map((one) => one.customer).sort());
    expect(ready.every((one) => one.state === 'waiting')).toBe(true);
    for (const [list, day] of [
      [today, TODAY],
      [next, addDays(TODAY, 1)],
    ] as const) {
      const mine = ready.filter((one) => one.day === day);
      expect(mine.map(code).sort()).toEqual(list.map((one) => one.customer).sort());
      expect(new Set(mine.map((one) => one.driver.id)).size).toBe(1);
    }
    expect(ready.map((one) => one.driverNote).filter(Boolean)).toEqual(
      today.flatMap((one) => one.driverNote ?? []),
    );
    // "Kênh đặt hàng" is ticked for the note: read on it from its order
    expect(ready.every((one) => typeof one.order.extra!['channel'] === 'string')).toBe(true);

    // the accepted orders and notes of the day keep their numbers: every ready one comes after them
    const readyIds = new Set(ready.map((one) => one.order.id));
    const sent = orders.find(
      (one) => one.outside?.how === 'carrier' && code(one) === carried!.customer,
    )!;
    expect(sent).toMatchObject({
      state: 'confirmed',
      request: null,
      outside: { how: 'carrier', carrier: carried!.carrier, code: carried!.code },
      extra: carried!.order,
    });
    readyIds.add(sent.id);
    const numbers = (of: { number: string }[]) => of.map((one) => one.number).sort();
    const ofYesterday = orders.filter((one) => one.day === yesterday);
    expect(numbers(ofYesterday.filter((one) => readyIds.has(one.id)))).toEqual(
      numbers(ofYesterday).slice(-readyIds.size),
    );
    const given = notes.filter((one) => madeOn(one.id) === yesterday);
    expect(numbers(given.filter((one) => ready.includes(one)))).toEqual(
      numbers(given).slice(-ready.length),
    );
    const lines = await history(sent);
    expect(lines.map((line) => line.action)).toEqual([
      'order.create',
      'order.confirm',
      'order.status',
      // the goods counted, all there
      'order.count',
      'order.status',
      'order.outside',
    ]);
  }, 60_000);

  it.each([
    ['in the afternoon', NOW],
    ['before the day’s work begins', vietnamAt(TODAY, '07:00')],
  ])(
    'leaves an order of the last two days at every name the line gives one, made %s',
    async (_, now) => {
      await up(false);

      await makeDays({
        storage: store.storage,
        code: SHOP.code,
        password: LOCAL_ROOT_PASSWORD,
        days: { ...WHOLE, back: 2 },
        now,
        activity: clientOf(audit),
        photos: sink(),
      });

      const { call, orders, notes, history } = await read();
      const { data } = await call<{ data: { line: Line } }>('GET', copyRoute('list-fields'));
      const flow = flowOfLine(data.line);
      const { statuses, parted } = flow.kinds['order'];
      // the names the company's line gives an order, the draft aside, and the one of a part delivered
      const names = statuses.filter(({ stage }) => stage !== 'draft').map(({ key }) => key);
      expect(parted).toBeDefined();
      const recent = orders.filter((order) => order.day >= addDays(TODAY, -1));
      const shown = new Set(recent.map((order) => shownStatusOf(flow, order)));
      expect([...names, 'parted'].filter((name) => !shown.has(name))).toEqual([]);
      // the one in part went through its day as an order does: given that day, some minutes between its acts, none
      // later than the shop was made, with the parcels of what it carries
      const part = recent.find((order) => order.delivered)!;
      const note = notes.find((one) => one.id === part.delivered![0].id)!;
      const acts = await history(part);
      const times = [...new Set(acts.slice(1).map((line) => Date.parse(line.at)))];
      const apart = times.slice(1).map((time, at) => (time - times[at]) / 60_000);
      expect(Math.min(...apart)).toBeGreaterThanOrEqual(10);
      expect(Math.max(...apart)).toBeLessThanOrEqual(40);
      expect(times.at(-1)!).toBeLessThanOrEqual(now);
      expect(note.day).toBe(vietnamDay(times.at(-1)!));
      const pieces = part.delivered![0].lines.reduce((all, line) => all + line.quantity, 0);
      expect(note.extra['parcels']).toBe(Math.max(1, Math.ceil(pieces / WHOLE.parcels!.pieces)));
      // one beside the path was reached from the step before it, by the press a person makes
      for (const [at, { key, aside }] of data.line.steps.entries()) {
        if (!aside) continue;
        // not one delivered in part, whose rest came back to this step
        const one = recent.find((order) => order.status === key && !order.delivered)!;
        const pressed = (await history(one)).flatMap((line) => line.status ?? []);
        // the order left short has a piece or two counted missing
        if (key === 'short') expect(one.count!.short[0]!.quantity).toBeLessThanOrEqual(2);
        expect(pressed).toEqual(
          [...data.line.steps.slice(0, at).filter((step) => !step.aside), { key }].map(
            (step) => step.key,
          ),
        );
      }
    },
    60_000,
  );

  it('leaves what it can where a day has fewer orders than names, a given note waiting where it has no step to set off by', async () => {
    await up(false);
    const call = await asRoot();
    const word = (vi: string) => ({ vi, en: vi });
    const line: Line = { steps: [{ key: 'packed', word: word('Đã soạn') }] };
    const { version } = await call<{ version: string | null }>('GET', ROUTES.flowSetup);
    await call('PUT', ROUTES.flowSetup, { line, version });

    await make({ ...DAYS, back: 2, perDay: [2, 2], ready: undefined });

    const { orders } = await read();
    expect(orders.length).toBeGreaterThan(0);
    expect(orders.length).toBeLessThanOrEqual(4);
    // a note was given and waits: the order holds it still
    expect(orders.some((order) => order.state === 'confirmed' && order.request)).toBe(true);
  }, 60_000);

  it('goes through a company’s own steps, of the order and of the note', async () => {
    await up(false);
    const call = await asRoot();
    const word = (vi: string) => ({ vi, en: vi });
    const line: Line = {
      confirmed: { word: word('Chờ soạn') },
      steps: [{ key: 'packed', word: word('Đã soạn') }],
      left: { note: { word: word('Đang giao') } },
    };
    const { version } = await call<{ version: string | null }>('GET', ROUTES.flowSetup);
    await call('PUT', ROUTES.flowSetup, { line, version });

    // the note's fields are whatever the entry names: here ones no product holds
    // and a kind may say nothing of ready orders
    await make({ ...DAYS, back: 3, note: { sizes: 'none', colours: 'none' }, ready: undefined });

    const { notes, orders, history } = await read();
    for (const order of orders) {
      expect(order.note!.split('\n').at(-1)).toMatch(/^[A-Z]{2}-\d\d \d+/);
    }
    const note = notes.find((one) => one.state === 'delivered')!;
    const lines = await history(orders.find((one) => one.id === note.order.id)!);
    expect(
      lines
        .filter((line) => line.status !== undefined)
        .map((line) => [line.action, line.status, line.by === note.driver.name]),
    ).toEqual([
      ['order.status', 'packed', false],
      ['delivery.status', 'left', true],
    ]);
  }, 60_000);

  it('go through credo’s own steps in a shop that saved no line', async () => {
    KIND.flow = null;
    await up(false);

    await make({ ...DAYS, back: 3 });

    const { notes, orders, history } = await read();
    const note = notes.find((one) => one.state === 'delivered')!;
    const lines = await history(orders.find((one) => one.id === note.order.id)!);
    expect(
      lines.filter((line) => line.action === 'order.status').map((line) => line.status),
    ).toEqual(['accepted', 'ready']);
  }, 60_000);

  it('are made by `up` as it makes the shop, said on its line, and never again', async () => {
    KIND.days = DAYS;

    const first = await up(true);

    expect(first.lines[0]).toMatch(
      /, filled as sportswear, with \d+ orders of the last 8 days, each person signing in by their code$/,
    );
    const before = JSON.stringify([...store.records].sort());
    const again = await up(true, first.made);
    expect(again.lines[0]).not.toContain('orders of the last');
    expect(JSON.stringify([...store.records].sort())).toBe(before);
  }, 60_000);

  it('are none for a kind that says nothing of days', async () => {
    KIND.days = undefined;

    const { lines } = await up(true);

    expect(lines[0]).toContain('filled as sportswear, each person');
    expect((await read()).orders).toEqual([]);
  }, 60_000);

  it('that stop part way say so in one line, the shop left as far as it got', async () => {
    KIND.days = DAYS;

    const { lines } = await up(true, {}, () => {
      throw new Error('disk full');
    });

    expect(lines).toEqual([
      expect.stringContaining('filled as sportswear, each person signing in by their code'),
      expect.stringMatching(
        /^Tiệm Thử: its orders of the last 8 days stopped, the shop left as it is: \d+ of \d+ orders written: disk full$/,
      ),
      expect.stringContaining('the password'),
    ]);
    expect((await read()).orders.length).toBeGreaterThan(0);
  }, 60_000);

  it('tell their watch where they stand after each act, and stop where it throws', async () => {
    await up(false);
    const seen: { done: number; acts: number; written: number; planned: number }[] = [];

    await expect(
      make(DAYS, sink().keep, (at) => {
        seen.push(at);
        if (seen.length === 2) throw new Error('too slow');
      }),
    ).rejects.toThrow(/^[12] of \d+ orders written: too slow$/);

    expect(seen.map((at) => at.done)).toEqual([1, 2]);
    expect(seen[0]).toMatchObject({ written: 1 });
    expect(seen[0].acts).toBeGreaterThan(seen[0].planned);
  }, 60_000);

  it('are not begun where nobody stands in the department that drives them', async () => {
    await up(false);

    await expect(make({ ...DAYS, drivers: 'Kho' })).rejects.toThrow(
      '0 of 0 orders written: nobody stands in Kho',
    );
  }, 60_000);

  it('say which call was refused', async () => {
    await up(false);

    await expect(
      makeDays({
        storage: store.storage,
        code: SHOP.code,
        password: 'not the password',
        days: DAYS,
        now: NOW,
        activity: clientOf(audit),
        photos: sink(),
      }),
    ).rejects.toThrow('POST /api/auth/sign-in answered 401');
  }, 60_000);
});

describe('where orders are left', () => {
  const line: Line = { steps: [] };
  const setOff = (setsOff: boolean) =>
    standsOf(line, [], setsOff).filter((stand) => stand.then === 'left');

  it('holds a note set off only where the note has such a step', () => {
    expect(setOff(true)).toHaveLength(1);
    expect(setOff(false)).toEqual([]);
  });
});

describe('the steps a record goes through', () => {
  it('are none for a company that names none of its own', () => {
    expect(
      ownSteps(BARE_FLOW, 'order', { id: '', state: 'confirmed' }, { root: true, permissions: {} }),
    ).toEqual([]);
  });
});
