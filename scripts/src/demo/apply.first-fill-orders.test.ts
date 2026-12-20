import { ROOT_NAME } from '@credo/bff/clients';
import { newVersion } from '@credo/bff/ids';
import {
  COPIES_ROUTE,
  type CopiesReply,
  copyRoute,
  type CStorageClient,
  dayCopy,
  type Reconciliation,
  type StoredClosedDays,
  type StoredDeliveries,
  storedClosedDaysSchema,
  storedOrdersSchema,
  employeeRoutes,
  recordKeys,
  ROUTES,
  driversOf,
} from '@credo/shared';
import { beforeAll, describe, expect, it } from 'vitest';
import { dueOn } from '../due';
import { FORGETTING_SINK } from '../running/photo-store';
import { applyCopy, HISTORY_DAYS } from './apply';
import { staffSetupOf } from './company';
import { addDays, atMinute } from './days';
import { readLedger, SEED_BLOCKS, writeLedger } from './ledger';
import { plannedDeliveries, plannedOrders } from './orders';
import { closeOf } from './reconcile';
import { MANAGER, SCENARIOS } from './scenarios';
import { ANCHOR, dayEvents, staffAsOf } from './staff';
import {
  A1,
  A2,
  fresh,
  make,
  tenantOf,
  everything,
  hooked,
  down,
  asRoot,
  staffSeenBy,
  TODAY,
  useCStorage,
} from './apply-support';

useCStorage();

describe('the copy’s orders, deliveries and closed days, written with the first fill', () => {
  const FIRST = '2026-10-08';
  /** A customer's code; a walk-in has none. */
  const codeOf = (customer: { code: string } | { walkIn: true }) =>
    'code' in customer ? customer.code : '';
  const PAST = Array.from({ length: HISTORY_DAYS }, (_, at) => addDays(FIRST, at));
  /** The requests for a delivery day, from the lists of the days they were made on. */
  const deliveriesOn = async (root: Awaited<ReturnType<typeof asRoot>>, day: string) => ({
    records: await dueOn(
      async (held) => (await root('POST', COPIES_ROUTE, { held })).json<CopiesReply>(),
      day,
    ),
  });
  const requestsOf = async (root: Awaited<ReturnType<typeof asRoot>>, day: string) =>
    (await deliveriesOn(root, day)).records.map(({ record }) => record);
  const ordersOf = async (root: Awaited<ReturnType<typeof asRoot>>, day: string) =>
    storedOrdersSchema
      .parse((await root('GET', copyRoute(dayCopy('orders', day)))).json<{ data: unknown }>().data)
      .records.map(({ record }) => record);
  const closedOf = async (root: Awaited<ReturnType<typeof asRoot>>, day: string) =>
    storedClosedDaysSchema
      .parse(
        (await root('GET', copyRoute(dayCopy('closed-days', day)))).json<{ data: unknown }>().data,
      )
      .records.map(({ record }) => record);

  let storage: CStorageClient;
  let root: Awaited<ReturnType<typeof asRoot>>;
  let id: string;
  let lines: string[];
  /** The pictures the seed sent, by the path of the address it asked. */
  const kept = new Map<string, Buffer>();
  beforeAll(async () => {
    storage = await fresh();
    const made = await make(storage, A1);
    root = await asRoot(storage, A1.code, made.password);
    lines = [];
    await applyCopy(storage, A1, TODAY, (line) => lines.push(line), {
      store: FORGETTING_SINK.store,
      keep: (address, bytes) => void kept.set(new URL(address).pathname, bytes),
    });
    id = await tenantOf(storage, A1.code);
  });

  it('the week holds each day’s planned orders, none on a Sunday, most sent, a few left drafts, a few cancelled', async () => {
    let drafts = 0;
    let cancelled = 0;
    let sent = 0;
    for (const day of PAST) {
      const held = await ordersOf(root, day);
      const planned = plannedOrders(A1.client, A1.scenario, day);
      expect(held).toHaveLength(planned.length);
      expect(held.map((one) => `${codeOf(one.customer)}|${one.madeAt}`).sort()).toEqual(
        planned.map((one) => `${one.customer}|${one.madeAt}`).sort(),
      );
      drafts += held.filter((one) => one.state === 'draft').length;
      cancelled += held.filter((one) => one.state === 'cancelled').length;
      sent += held.filter((one) => ['confirmed', 'fulfilled'].includes(one.state)).length;
    }
    expect(await ordersOf(root, '2026-10-25')).toEqual([]);
    expect(sent).toBeGreaterThan(drafts + cancelled);
    expect(drafts + cancelled).toBeGreaterThan(0);
    expect(lines).toContain(`${A1.code}: 2026-10-25 applied, 0 events`);
    expect(
      lines.some((line) =>
        /: 2026-10-08 orders: \d+ saved, \d+ sent, \d+ cancelled, \d+ left drafts$/.test(line),
      ),
    ).toBe(true);
  });

  it('every request of a past day was delivered or cancelled, the delivered with a photo under 10 KB and their orders fulfilled; the requests for today wait', async () => {
    const keys = recordKeys.tenant(id);
    let delivered = 0;
    for (const day of PAST) {
      const requests = await requestsOf(root, day);
      for (const request of requests) {
        expect(['delivered', 'cancelled']).toContain(request.state);
        if (request.state !== 'delivered') continue;
        delivered++;
        // the record names the object, and the object is the picture, sent under 10 KB
        const { photos } = (await storage.getRecord(keys.deliveryPhoto(request.id)))!.data as {
          photos: { name: string; photo: string }[];
        };
        // the seed sends one picture a note, each under an id of its own that the delivery named
        expect(photos).toHaveLength(1);
        const { name, photo } = photos[0];
        expect(kept.get(`/seed/${name}`)!.length).toBeLessThan(10_000);
        // the photo's own record names who took it and when: the delivery's own time, so a caption reads true
        const record = (await storage.getRecord(keys.photo(photo)))!.data as {
          takenAt: number;
          source: string;
          by: { code: string };
        };
        expect(record.takenAt).toBe(request.deliveredAt);
        // taken with the camera, as the fake's data set says, so the office's caption reads the same
        expect(record.source).toBe('camera');
        expect(record.by.code).toBe(request.driver.code);
        const order = (await ordersOf(root, request.order.day)).find(
          ({ id: one }) => one === request.order.id,
        );
        expect(order?.state).toBe('fulfilled');
        expect(request.deliveredAt).toBeGreaterThan(request.madeAt);
      }
    }
    const today = await requestsOf(root, TODAY);
    const planned = plannedDeliveries(A1.client, A1.scenario, TODAY).filter(
      (one) => one.madeAt < atMinute(TODAY, 0),
    );
    const waiting = today.filter((request) => request.state === 'waiting');
    expect(waiting).toHaveLength(planned.length);
    expect(today.every((request) => ['waiting', 'cancelled'].includes(request.state))).toBe(true);
    expect(delivered).toBeGreaterThan(20);
    expect(lines).toContain(`${A1.code}: ${waiting.length} requests wait for ${TODAY}, today`);
    expect(
      lines.some((line) => /requests delivered with a photo, the largest \d+ bytes$/.test(line)),
    ).toBe(true);
  });

  it('every past driver’s day with a request was closed by the office’s manager, with the cash the scenario’s odds hand in, and today’s are open', async () => {
    const closer = SCENARIOS.S1.reconciliation.closer;
    const manager = staffAsOf(A1.client, A1.scenario, ANCHOR).find(
      (one) => one.department === closer && one.position === MANAGER,
    )!;
    let gaps = 0;
    for (const day of PAST) {
      const requests = await requestsOf(root, day);
      const closed = await closedOf(root, day);
      const drivers = new Set(
        requests.filter((one) => one.state === 'delivered').map((one) => one.driver.id),
      );
      expect(closed.map((one) => one.driver.id).sort()).toEqual([...drivers].sort());
      for (const one of closed) {
        const expected = closeOf(A1.client, A1.scenario, day, one.driver.code, one.toCollect!);
        expect(one.handedIn).toBe(expected.handedIn);
        expect(one.closedAt).toBe(expected.at);
        expect(one.closedBy.code).toBe(manager.code);
        if (one.difference !== 0) gaps++;
      }
    }
    expect(gaps).toBeGreaterThan(0);
    expect(await closedOf(root, TODAY)).toEqual([]);
  });

  it('the ledger names the blocks, and a copy filled without them keeps its staff’s days and gets no order', async () => {
    expect((await readLedger(storage, id))!.ledger.blocks).toEqual([...SEED_BLOCKS]);
    const other = await fresh();
    const made = await make(other, A2);
    const otherId = await tenantOf(other, A2.code);
    const otherRoot = await asRoot(other, A2.code, made.password);
    await writeLedger(
      other,
      otherId,
      { client: 'A', scenario: 'S1', firstDay: FIRST, lastDay: addDays(FIRST, -1), filled: false },
      null,
    );
    const quiet: string[] = [];

    const report = await applyCopy(other, A2, TODAY, (line) => quiet.push(line));

    expect(report).toMatchObject({ status: 'ok', filled: true });
    expect(report.days).toHaveLength(HISTORY_DAYS);
    for (const day of PAST) {
      expect(await ordersOf(otherRoot, day)).toEqual([]);
      expect(await requestsOf(otherRoot, day)).toEqual([]);
    }
    expect(quiet.some((line) => line.includes('orders:') || line.includes('deliveries:'))).toBe(
      false,
    );
    expect((await readLedger(other, otherId))!.ledger.blocks).toBeUndefined();
  });

  it('a day applied again finds its orders there, its requests delivered and its days closed, and writes none twice', async () => {
    const before = (await everything(storage, A1.code)).filter(
      ({ key }) => !key.includes('.session.'),
    );
    const ledger = (await readLedger(storage, id))!;
    const last = addDays(TODAY, -1);
    // two days back: the first of them is the day a run before may have previewed, found without a word (`known`)
    const first = addDays(last, -1);
    await writeLedger(storage, id, { ...ledger.ledger, lastDay: addDays(first, -1) }, ledger.tag);

    const report = await applyCopy(storage, A1, TODAY);

    expect(report).toMatchObject({ status: 'ok', days: [first, last] });
    const orders = plannedOrders(A1.client, A1.scenario, last).length;
    expect(
      report.skipped.filter((line) => /^the order of .* is already there$/.test(line)),
    ).toHaveLength(orders);
    expect(report.skipped.some((line) => /^GH-\d{6}-\d+ is already delivered$/.test(line))).toBe(
      true,
    );
    expect(report.skipped.some((line) => line.endsWith(`'s ${last} is already closed`))).toBe(true);
    const after = (await everything(storage, A1.code)).filter(
      ({ key }) => !key.includes('.session.') && !key.endsWith('.seed'),
    );
    expect(after.map(({ key }) => key).sort()).toEqual(
      before
        .filter(({ key }) => !key.endsWith('.seed'))
        .map(({ key }) => key)
        .sort(),
    );
  });

  it('a request whose driver was archived by its users is left waiting and named, its driver’s day left open', async () => {
    const other = await fresh();
    const made = await make(other, A1);
    const otherRoot = await asRoot(other, A1.code, made.password);
    const otherId = await tenantOf(other, A1.code);
    await applyCopy(other, A1, TODAY);
    const waiting = (await requestsOf(otherRoot, TODAY)).find((one) => one.state === 'waiting')!;
    const doc = (await staffSeenBy(otherRoot)).people.find(
      ({ employee }) => employee.code === waiting.driver.code,
    )!;
    expect(
      (await otherRoot('POST', employeeRoutes.archive(doc.employee.id), { version: doc.version }))
        .statusCode,
    ).toBeLessThan(300);

    const report = await applyCopy(other, A1, addDays(TODAY, 1));

    expect(report.status).toBe('ok');
    expect(report.skipped).toContain(
      `${waiting.number}: its driver has left or may no longer deliver, left waiting`,
    );
    expect(report.skipped).toContain(
      `${waiting.driver.code}'s ${TODAY} has a request still waiting, left open`,
    );
    const again = (await requestsOf(otherRoot, TODAY)).find((one) => one.id === waiting.id)!;
    expect(again.state).toBe('waiting');
    expect(
      (await closedOf(otherRoot, TODAY)).some((one) => one.driver.id === waiting.driver.id),
    ).toBe(false);
    expect((await readLedger(other, otherId))!.ledger.lastDay).toBe(TODAY);
  });

  it('a driver with no sign-in record stops the run, an office manager with none leaves the days open and named', async () => {
    const closer = staffAsOf(A1.client, A1.scenario, ANCHOR).find(
      (one) => one.department === SCENARIOS.S1.reconciliation.closer && one.position === MANAGER,
    )!;
    /** A copy filled to yesterday, then with every sign-in gone but those `keep` says. */
    const filled = async (keep: (owner: string, closerId: string) => boolean) => {
      const other = await fresh();
      const made = await make(other, A1);
      const otherRoot = await asRoot(other, A1.code, made.password);
      const prefix = `tenant.${await tenantOf(other, A1.code)}.user.`;
      await applyCopy(other, A1, TODAY);
      const closerId = (await staffSeenBy(otherRoot)).people.find(
        ({ employee }) => employee.code === closer.code,
      )!.employee.id;
      for (const { key } of (await other.listRecords(prefix)).records) {
        if (!keep(key.slice(prefix.length), closerId)) await other.removeRecord(key);
      }
      return other;
    };

    // The days after: a driver's delivery has no session to make.
    const drivers = await filled((owner, closerId) => owner === ROOT_NAME || owner === closerId);
    await expect(applyCopy(drivers, A1, addDays(TODAY, 1))).rejects.toThrow(
      /found no sign-in record for/,
    );

    const managers = await filled((owner, closerId) => owner !== closerId);
    const second = await applyCopy(managers, A1, addDays(TODAY, 1));

    expect(second.skipped.some((line) => line.includes('the office manager has no sign-in'))).toBe(
      true,
    );
  });

  it('a refusal of a driver’s session that is not the driver leaving stops the run, never a skip', async () => {
    const other = await fresh();
    await make(other, A1);
    const broken: CStorageClient = {
      ...other,
      getRecord: async (key) => {
        const found = await other.getRecord(key);
        const user = (found?.data as { user?: string } | undefined)?.user;
        return key.includes('.session.') && user !== undefined && user !== ROOT_NAME ? null : found;
      },
    };

    await expect(applyCopy(broken, A1, TODAY)).rejects.toThrow(/answered 401/);
  });

  it('an order or request changed by its users before the seed’s next call is left, named, and only a 404 or a 409 is a skip', async () => {
    const other = await fresh();
    await make(other, A1);
    let confirms = 0;
    let cancels = 0;
    let closes = 0;
    let delivers = 0;
    const moving: CStorageClient = hooked(other, {
      beforePut: async (key, data, ifTag) => {
        if (key.includes('.deliveries.')) {
          const held = (await other.getRecord(key))?.data as StoredDeliveries | undefined;
          const { records } = data as StoredDeliveries;
          const moved = records.find(
            ({ record }, at) =>
              record.state === 'delivered' && held?.records[at]?.record.state === 'waiting',
          );
          if (moved && delivers++ === 0) {
            const theirs = {
              v: newVersion(),
              record: { ...moved.record, state: 'cancelled', deliveredAt: undefined },
            };
            const others = records.map((one) => (one === moved ? theirs : one));
            await other.putRecord(key, { records: others }, ifTag);
          }
          return;
        }
        if (key.includes('.closed-days.')) {
          // The users close the same driver's day first, with other cash.
          const { records } = data as StoredClosedDays;
          const held = (await other.getRecord(key))?.data as StoredClosedDays | undefined;
          if (records.length > (held?.records.length ?? 0) && closes++ === 0) {
            const { record } = records.at(-1)!;
            const theirs = {
              v: newVersion(),
              record: { ...record, handedIn: record.handedIn! + 1 },
            };
            await other.putRecord(key, { records: [...records.slice(0, -1), theirs] }, ifTag);
          }
          return;
        }
        if (!key.includes('.orders.') || !ifTag) return;
        // An order the seed is about to confirm or to cancel is saved by its users first.
        const held = storedOrdersSchema.parse((await other.getRecord(key))!.data);
        const next = storedOrdersSchema.parse(data).records;
        const acted = (state: string) =>
          held.records.find(({ v }, at) => next[at].v !== v && next[at].record.state === state);
        const moved =
          (acted('confirmed') && confirms++ === 0 && acted('confirmed')) ||
          (acted('cancelled') && cancels++ === 0 && acted('cancelled'));
        if (!moved) return;
        const theirs = { v: newVersion(), record: { ...moved.record, extra: { theirs: true } } };
        const records = held.records.map((one) => (one === moved ? theirs : one));
        await other.putRecord(key, { ...held, records }, ifTag);
      },
    });

    const report = await applyCopy(moving, A1, TODAY);

    expect(report.status).toBe('ok');
    expect(
      report.skipped.some((line) =>
        /^DH-\d{6}-\d+ was changed by its users before it was sent$/.test(line),
      ),
    ).toBe(true);
    expect(
      report.skipped.some((line) =>
        /^DH-\d{6}-\d+ was changed by its users before it was cancelled$/.test(line),
      ),
    ).toBe(true);
    expect(
      report.skipped.some((line) => /^GH-\d{6}-\d+ was changed by its users$/.test(line)),
    ).toBe(true);
    expect(
      report.skipped.some((line) => /^GH-\d{6}-\d+ was changed by its users$/.test(line)),
    ).toBe(true);
    expect(
      report.skipped.some((line) => /'s 2026-10-\d+ was changed by its users, left$/.test(line)),
    ).toBe(true);
  });

  it('an order its users changed before its first confirm is left, named: the one not yet given a delivery note as the one to be sent', async () => {
    const other = await fresh();
    await make(other, A1);
    const moving: CStorageClient = hooked(other, {
      beforePut: async (key, data, ifTag) => {
        if (!key.includes('.orders.') || !ifTag) return;
        // every order the seed is about to confirm is saved by its users first
        const held = storedOrdersSchema.parse((await other.getRecord(key))!.data);
        const next = storedOrdersSchema.parse(data).records;
        const moved = held.records.find(
          ({ v }, at) => next[at].v !== v && next[at].record.state === 'confirmed',
        );
        if (!moved) return;
        const theirs = { v: newVersion(), record: { ...moved.record, extra: { theirs: true } } };
        const records = held.records.map((one) => (one === moved ? theirs : one));
        await other.putRecord(key, { ...held, records }, ifTag);
      },
    });

    const report = await applyCopy(moving, A1, TODAY);

    expect(report.status).toBe('ok');
    for (const word of ['confirmed', 'sent']) {
      expect(
        report.skipped.some((line) =>
          new RegExp(`^DH-\\d{6}-\\d+ was changed by its users before it was ${word}$`).test(line),
        ),
        word,
      ).toBe(true);
    }
  });

  it('a refusal of a call that is not a 404 or a 409 stops the run red, never a skip', async () => {
    const other = await fresh();
    await make(other, A1);
    const failing = hooked(other, {
      beforePut: (key, data) =>
        key.includes('.deliveries.') &&
        (data as StoredDeliveries).records.some(({ record }) => record.state === 'delivered')
          ? Promise.reject(down())
          : Promise.resolve(),
    });

    await expect(applyCopy(failing, A1, TODAY)).rejects.toThrow(/POST .*\/deliver answered 5\d\d/);
  });

  it('a driver whose day its users closed is sent nothing more by the seed, the order goes to another driver and the run goes on green', async () => {
    const other = await fresh();
    const made = await make(other, A1);
    await applyCopy(other, A1, addDays(TODAY, -1));
    const last = addDays(TODAY, -1);
    const sent = plannedOrders(A1.client, A1.scenario, last).filter(
      (plan) => plan.outcome !== 'draft',
    );
    const first = sent[0];
    const root = await asRoot(other, A1.code, made.password);
    const { setup, people } = await staffSeenBy(root);
    const drivers = driversOf(
      setup,
      people.map(({ employee }) => employee),
    );
    const leaving = new Set(
      dayEvents(A1.client, A1.scenario, first.sendFor).flatMap((e) =>
        e.kind === 'leave' ? [e.code] : [],
      ),
    );
    const eligible = drivers.filter((one) => !leaving.has(one.code));
    const drawn = eligible[Math.floor(first.driverDraw * eligible.length)];
    // The office closed the drawn driver's day for the day the order is sent for.
    const key = recordKeys.tenant(await tenantOf(other, A1.code)).closedDays(first.sendFor);
    const held = await other.getRecord(key);
    const closed: Reconciliation = {
      id: drawn.id,
      day: first.sendFor,
      driver: drawn,
      requests: [],
      toCollect: 0,
      handedIn: 0,
      difference: 0,
      closedBy: { id: null, code: null, name: ROOT_NAME },
      closedAt: Date.now(),
    };
    await other.putRecord(
      key,
      { records: [{ v: newVersion(), record: closed }] },
      held?.tag ?? null,
    );
    const lines: string[] = [];

    const report = await applyCopy(other, A1, TODAY, (line) => lines.push(line));

    expect(report.status).toBe('ok');
    const requests = await requestsOf(root, first.sendFor);
    const mine = requests.find(
      (one) => codeOf(one.customer) === first.customer && one.madeAt === first.sentAt,
    );
    expect(mine).toBeDefined();
    expect(mine!.driver.id).not.toBe(drawn.id);
    expect(
      requests.filter((one) => one.driver.id === drawn.id && one.madeAt >= atMinute(last, 0)),
    ).toEqual([]);
    expect(lines).toContain(`${A1.code}: ${drawn.code}'s ${first.sendFor} is closed, sent nothing`);
  });

  it('a copy with no drivers who deliver leaves its sent orders drafts, a copy with no customers or products leaves its orders, each named', async () => {
    const noDrivers = await fresh();
    const made = await make(noDrivers, A1);
    const noDriversRoot = await asRoot(noDrivers, A1.code, made.password);
    const noDriversId = await tenantOf(noDrivers, A1.code);
    await writeLedger(
      noDrivers,
      noDriversId,
      {
        client: 'A',
        scenario: 'S1',
        firstDay: FIRST,
        lastDay: addDays(FIRST, -1),
        filled: false,
        blocks: SEED_BLOCKS,
      },
      null,
    );
    const setup = staffSetupOf('S1');
    const version = (await noDriversRoot('GET', ROUTES.staffSetup)).json<{ version: string }>();
    expect(
      (
        await noDriversRoot('PUT', ROUTES.staffSetup, {
          setup: {
            ...setup,
            departments: setup.departments.map((one) => ({ ...one, permissions: {} })),
          },
          version: version.version,
        })
      ).statusCode,
    ).toBe(200);

    const report = await applyCopy(noDrivers, A1, TODAY);

    expect(
      report.skipped.some((line) =>
        /^DH-\d{6}-\d+: no driver who delivers, left a draft$/.test(line),
      ),
    ).toBe(true);
    const held = await ordersOf(noDriversRoot, FIRST);
    expect(held.length).toBeGreaterThan(0);
    expect(held.every((one) => one.state === 'draft')).toBe(true);

    const empty = await fresh();
    await make(empty, A2);
    const emptyId = await tenantOf(empty, A2.code);
    await writeLedger(
      empty,
      emptyId,
      {
        client: 'A',
        scenario: 'S1',
        firstDay: FIRST,
        lastDay: addDays(FIRST, -1),
        filled: true,
        blocks: SEED_BLOCKS,
      },
      null,
    );

    const none = await applyCopy(empty, A2, TODAY);

    expect(
      none.skipped.some((line) =>
        /^an order of .* a customer or product is no longer there$/.test(line),
      ),
    ).toBe(true);
  });
});
