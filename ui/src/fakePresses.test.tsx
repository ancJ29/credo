import {
  DEFAULT_FLOW,
  type FlowConfig,
  newFiledId,
  type OrderDoc,
  type PressList,
  type Presses,
  STARTING_SHOWN,
} from '@credo/shared';
import {
  DEMO_CODE,
  DEMO_CUSTOMERS,
  DEMO_EMPLOYEES,
  DEMO_OWN_STATUSES,
  DEMO_PRESSES,
  DEMO_PRODUCTS,
  DEMO_STAFF_SETUP,
  DEMO_TODAY,
  DEMO_WAREHOUSE,
  demoId,
} from '@credo/shared/demo';
import { describe, expect, it } from 'vitest';
import { ApiError } from './api';
import { createFakeApi, fakeParts, parseCue } from './fake';

const person = (code: string) => DEMO_EMPLOYEES.find((one) => one.code === code)!;
const handleOf = (code: string) => `fake.session.${person(code).id}`;
/** The office holds every right of the orders and is named nowhere; the warehouse sees and holds no right
 * to change; the delivery department sees no order and no delivery. */
const HOLDER = handleOf('EMP-0001');
const NAMED = handleOf('EMP-0003');
const MEMBER = handleOf('EMP-0004');
const BLIND = handleOf('EMP-0006');
const ROOT = 'fake.session';
const WAREHOUSE = DEMO_STAFF_SETUP.departments[0].id;
const DRIVER = person('EMP-0005').id;

const list = (named: Partial<PressList> = {}): PressList => ({
  departments: [],
  people: [],
  without: [],
  ...named,
});
const at = (steps: string[], one: PressList): Presses =>
  Object.fromEntries(steps.map((step) => [step, one]));

const memory = () => {
  const kept = new Map<string, string>();
  return {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  };
};

/** One fake the device of which can be signed in as anyone in turn, its flow and lists saved by the root. */
function shop() {
  let held = ROOT;
  const storage = memory();
  const api = createFakeApi({
    device: { authId: () => held, operatorAuthId: () => null },
    cue: null,
    storage,
  });
  const as = (handle: string) => (held = handle);
  const flow = async (config: FlowConfig) => {
    as(ROOT);
    const { version } = await api.getFlowSetup();
    await api.saveFlowSetup({ flow: config, version });
  };
  const limit = async (presses: Presses) => {
    as(ROOT);
    const { version } = await api.getPresses();
    expect((await api.savePresses({ presses, version })).kind).toBe('saved');
  };
  return { api, as, flow, limit };
}
type Shop = ReturnType<typeof shop>;
type Press = () => Promise<unknown>;

const done = async (answer: Promise<{ kind: string; doc?: unknown }>) => {
  const reply = await answer;
  expect(reply.kind).toBe('done');
  return reply.doc as OrderDoc;
};
let made = 0;
const deliveryId = () => newFiledId('deliveries', DEMO_TODAY, demoId(900 + made));
const draft = async ({ api }: Shop) =>
  done(
    api.createOrder({
      id: newFiledId('orders', DEMO_TODAY, demoId(700 + (made += 1))),
      customerId: DEMO_CUSTOMERS[0].id,
      lines: [{ productId: DEMO_PRODUCTS[0].id, quantity: 1 }],
      extra: {},
    }),
  );
const toDriver = (doc: OrderDoc) => ({
  id: deliveryId(),
  version: doc.v,
  driverId: DRIVER,
  day: DEMO_TODAY,
});
const alone = async (s: Shop) => {
  const doc = await draft(s);
  return done(s.api.confirmOrder(doc.record.id, { version: doc.v }));
};
const given = async (s: Shop) => {
  const doc = await draft(s);
  return done(s.api.confirmOrder(doc.record.id, toDriver(doc)));
};
const noteOf = async (s: Shop) => {
  const doc = await given(s);
  const day = await s.api.deliveriesCopy(DEMO_TODAY, '');
  const notes = day.changed ? day.data.records : [];
  return notes.find(({ record }) => record.id === doc.record.request!.id)!;
};

const OFFICE_ON: FlowConfig = {
  ...DEFAULT_FLOW,
  kinds: {
    ...DEFAULT_FLOW.kinds,
    order: { ...DEFAULT_FLOW.kinds.order, officeDelivered: true },
  },
};
/** A company that names a status as where a give lands, with a way to it by hand. */
const GIVEN_ON_THE_WAY: FlowConfig = {
  ...DEMO_WAREHOUSE,
  kinds: {
    ...DEMO_WAREHOUSE.kinds,
    order: { ...DEMO_WAREHOUSE.kinds.order, given: 'on-the-way' },
  },
};
const CARRIER = { how: 'carrier', carrier: 'GHN' } as const;

const ROWS: [string, FlowConfig, string[], (s: Shop) => Promise<Press>][] = [
  [
    'a confirm with no driver',
    DEFAULT_FLOW,
    ['order/confirmed'],
    async (s) => {
      const doc = await draft(s);
      return () => s.api.confirmOrder(doc.record.id, { version: doc.v });
    },
  ],
  [
    'a confirm with a driver and a day',
    DEFAULT_FLOW,
    ['order/confirmed', 'request/waiting'],
    async (s) => {
      const doc = await draft(s);
      return () => s.api.confirmOrder(doc.record.id, toDriver(doc));
    },
  ],
  [
    'the give',
    DEFAULT_FLOW,
    ['request/waiting'],
    async (s) => {
      const doc = await alone(s);
      return () => s.api.sendOrder(doc.record.id, toDriver(doc));
    },
  ],
  [
    'a move',
    DEMO_WAREHOUSE,
    ['order/prepared'],
    async (s) => {
      const doc = await alone(s);
      return () => s.api.moveOrderStatus(doc.record.id, { version: doc.v, status: 'prepared' });
    },
  ],
  [
    'a plain move to the given step, by the give’s list',
    GIVEN_ON_THE_WAY,
    ['request/waiting'],
    async (s) => {
      const doc = await alone(s);
      return () => s.api.moveOrderStatus(doc.record.id, { version: doc.v, status: 'on-the-way' });
    },
  ],
  [
    'back to draft',
    DEFAULT_FLOW,
    ['order/draft'],
    async (s) => {
      const doc = await alone(s);
      return () => s.api.reopenOrder(doc.record.id, { version: doc.v });
    },
  ],
  [
    'a cancel',
    DEFAULT_FLOW,
    ['order/cancelled'],
    async (s) => {
      const doc = await draft(s);
      return () => s.api.cancelOrder(doc.record.id, { version: doc.v });
    },
  ],
  [
    'the counter',
    DEFAULT_FLOW,
    ['order/fulfilled'],
    async (s) => {
      const doc = await alone(s);
      return () =>
        s.api.sendOrderOutside(doc.record.id, { version: doc.v, outside: { how: 'counter' } });
    },
  ],
  [
    'a carrier',
    DEFAULT_FLOW,
    ['order/shipped'],
    async (s) => {
      const doc = await alone(s);
      return () => s.api.sendOrderOutside(doc.record.id, { version: doc.v, outside: CARRIER });
    },
  ],
  [
    'a carrier’s delivery',
    DEFAULT_FLOW,
    ['order/fulfilled'],
    async (s) => {
      const doc = await alone(s);
      const sent = await done(
        s.api.sendOrderOutside(doc.record.id, { version: doc.v, outside: CARRIER }),
      );
      return () => s.api.outsideDelivered(doc.record.id, { version: sent.v });
    },
  ],
  [
    'the office’s delivery',
    OFFICE_ON,
    ['request/delivered'],
    async (s) => {
      const doc = await given(s);
      return () => s.api.markDelivered(doc.record.id, { version: doc.v });
    },
  ],
  [
    'a note cancelled',
    DEFAULT_FLOW,
    ['request/cancelled'],
    async (s) => {
      const note = await noteOf(s);
      return () => s.api.cancelDelivery(note.record.id, { version: note.v });
    },
  ],
  [
    'a note’s move',
    DEMO_OWN_STATUSES,
    ['request/picked-up'],
    async (s) => {
      const note = await noteOf(s);
      return () =>
        s.api.moveDeliveryStatus(note.record.id, { version: note.v, status: 'picked-up' });
    },
  ],
];

const status = async (answer: Promise<unknown>) =>
  await answer.then(
    () => 'answered',
    (error: unknown) => (error instanceof ApiError ? error.status : 'not an ApiError'),
  );

describe('the fake on a step a company’s list limits, as the server', () => {
  it.each(ROWS)(
    'refuses %s to whoever its list does not let, and lets who it does',
    async (_name, config, steps, ready) => {
      const s = shop();
      await s.flow(config);
      /** A fresh record, its step's list saved once it is made. */
      const fresh = async (one: PressList) => {
        await s.limit({});
        const press = await ready(s);
        await s.limit(at(steps, one));
        return press;
      };
      const press = await fresh(
        list({
          departments: [WAREHOUSE],
          people: [person('EMP-0003').id, person('EMP-0006').id],
          without: [person('EMP-0004').id],
        }),
      );
      for (const who of [HOLDER, MEMBER, BLIND]) {
        s.as(who);
        expect(await status(press()), who).toBe(403);
      }
      s.as(NAMED);
      expect(await status(press())).toBe('answered');

      const theirs = await fresh(list({ departments: [WAREHOUSE] }));
      s.as(MEMBER);
      expect(await status(theirs())).toBe('answered');

      const owners = await fresh(list());
      s.as(HOLDER);
      expect(await status(owners())).toBe(403);
      s.as(ROOT);
      expect(await status(owners())).toBe('answered');
    },
    30_000,
  );

  const JUMPS: [string, FlowConfig, (s: Shop, doc: OrderDoc) => Promise<unknown>][] = [
    [
      'a move over the step',
      DEMO_WAREHOUSE,
      (s, doc) => s.api.moveOrderStatus(doc.record.id, { version: doc.v, status: 'on-the-way' }),
    ],
    [
      'the counter',
      DEMO_WAREHOUSE,
      (s, doc) =>
        s.api.sendOrderOutside(doc.record.id, { version: doc.v, outside: { how: 'counter' } }),
    ],
    [
      'a carrier',
      DEMO_WAREHOUSE,
      (s, doc) => s.api.sendOrderOutside(doc.record.id, { version: doc.v, outside: CARRIER }),
    ],
    [
      'a give that takes the order over the step',
      GIVEN_ON_THE_WAY,
      (s, doc) => s.api.sendOrder(doc.record.id, toDriver(doc)),
    ],
  ];

  it.each(JUMPS)(
    'refuses %s to who is not on the passed step’s list',
    async (_name, config, press) => {
      const s = shop();
      await s.flow(config);
      const doc = await alone(s);
      await s.limit({ 'order/prepared': list() });
      s.as(HOLDER);
      expect(await status(press(s, doc))).toBe(403);
      await s.limit({ 'order/prepared': list({ people: [person('EMP-0001').id] }) });
      s.as(HOLDER);
      expect(await status(press(s, doc))).toBe('answered');
    },
    30_000,
  );

  it('refuses a confirm with a driver that takes the order over the step', async () => {
    const s = shop();
    await s.flow(GIVEN_ON_THE_WAY);
    const doc = await draft(s);
    await s.limit({ 'order/prepared': list() });
    s.as(HOLDER);
    expect(await status(s.api.confirmOrder(doc.record.id, toDriver(doc)))).toBe(403);
    // over a version gone by the answer is the conflict's, not a refusal of the steps
    const stale = { ...toDriver(doc), version: 'gone' };
    expect(await status(s.api.confirmOrder(doc.record.id, stale))).toBe('answered');
  });

  it('lets a give that leaves the order at its step, and the step is still pressed while the note waits', async () => {
    const s = shop();
    await s.flow(DEMO_WAREHOUSE);
    const doc = await alone(s);
    await s.limit({ 'order/prepared': list({ people: [person('EMP-0003').id] }) });
    s.as(HOLDER);
    const sent = await done(s.api.sendOrder(doc.record.id, toDriver(doc)));
    expect(sent.record.status).toBeUndefined();

    s.as(NAMED);
    const prepared = await done(
      s.api.moveOrderStatus(doc.record.id, { version: sent.v, status: 'prepared' }),
    );
    expect(prepared.record.status).toBe('prepared');
  });

  it('asks who moves a note forward, not its driver, the order’s steps the move passes', async () => {
    const s = shop();
    await s.flow(DEMO_WAREHOUSE);
    const note = async () => {
      await s.limit({});
      s.as(ROOT);
      return noteOf(s);
    };
    const pick = async (of: Awaited<ReturnType<typeof note>>, as: string) => {
      s.as(as);
      return status(s.api.moveDeliveryStatus(of.record.id, { version: of.v, status: 'picked-up' }));
    };

    const first = await note();
    await s.limit({ 'order/prepared': list() });
    expect(await pick(first, HOLDER)).toBe(403);
    expect(await pick(first, handleOf('EMP-0005'))).toBe('answered');

    const second = await note();
    await s.limit({ 'order/prepared': list({ people: [person('EMP-0001').id] }) });
    expect(await pick(second, HOLDER)).toBe('answered');
  });

  it('asks no list of the driver’s own press', async () => {
    const s = shop();
    await s.flow(DEMO_OWN_STATUSES);
    const note = await noteOf(s);
    await s.limit({ 'request/picked-up': list() });
    s.as(handleOf('EMP-0005'));

    expect(
      await status(
        s.api.moveDeliveryStatus(note.record.id, { version: note.v, status: 'picked-up' }),
      ),
    ).toBe('answered');
  });

  it('lets no driver past their right: one it was taken from moves nothing a list does not give them', async () => {
    const s = shop();
    await s.flow(DEMO_OWN_STATUSES);
    const note = await noteOf(s);
    await s.limit({ 'order/draft': list() });
    const driver = person('EMP-0005');
    const staff = await s.api.staffCopy('');
    const read = staff.changed
      ? staff.data.people.find((one) => one.employee.id === DRIVER)!
      : null;
    await s.api.saveEmployee(DRIVER, {
      version: read!.version,
      name: driver.name,
      extra: {},
      permissions: { 'deliveries.canDeliver': false, 'deliveries.canView': true },
    });
    s.as(handleOf('EMP-0005'));

    expect(
      await status(
        s.api.moveDeliveryStatus(note.record.id, { version: note.v, status: 'picked-up' }),
      ),
    ).toBe(403);
  });

  it('refuses who holds no right at once in a company with no list, and past the guard with one', async () => {
    const s = shop();
    const doc = await draft(s);
    s.as(NAMED);
    expect(await status(s.api.cancelOrder(doc.record.id, { version: doc.v }))).toBe(403);
    await s.limit({ 'order/cancelled': list({ people: [person('EMP-0003').id] }) });
    s.as(NAMED);
    expect(await status(s.api.cancelOrder(doc.record.id, { version: doc.v }))).toBe('answered');
  });

  it('keeps the lists as the server does: none at first, over the version, a step of the company only, the section shown', async () => {
    const storage = memory();
    const api = createFakeApi({
      device: { authId: () => ROOT, operatorAuthId: () => 'fake.operator' },
      cue: null,
      storage,
    });
    expect(await api.getPresses()).toEqual({ presses: {}, version: null });
    await expect(
      api.savePresses({ presses: { 'order/nope': list() }, version: null }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(api.savePresses({ presses: 'x' as never, version: null })).rejects.toMatchObject({
      status: 400,
    });
    const saved = await api.savePresses({ presses: DEMO_PRESSES, version: null }).catch(() => null);
    // the default holds no "Đã soạn": its list is a step the company lacks
    expect(saved).toBeNull();
    const first = await api.savePresses({ presses: { 'order/draft': list() }, version: null });
    expect(first.kind).toBe('saved');
    expect((await api.savePresses({ presses: {}, version: null })).kind).toBe('conflict');
    await api.setSettingsShown(DEMO_CODE, {
      shown: { ...STARTING_SHOWN },
      version: (await api.getSettingsShown(DEMO_CODE)).version,
    });
    await expect(api.getPresses()).rejects.toMatchObject({ status: 403 });
    await expect(api.savePresses({ presses: {}, version: null })).rejects.toMatchObject({
      status: 403,
    });
  });

  it('keeps nobody both named and left out, as the server does', async () => {
    const s = shop();
    const [one, two] = [person('EMP-0003').id, person('EMP-0004').id];
    await s.limit({ 'order/draft': list({ people: [one, two], without: [one] }) });

    expect((await s.api.getPresses()).presses).toEqual({
      'order/draft': list({ people: [two], without: [one] }),
    });
  });

  it('answers a save of the lists over a cue as a conflict holding them', async () => {
    const api = createFakeApi({
      device: { authId: () => ROOT, operatorAuthId: () => null },
      cue: parseCue('savePresses:409'),
    });

    expect(await api.savePresses({ presses: {}, version: null })).toEqual({
      kind: 'conflict',
      current: { presses: {}, version: null },
    });
  });

  it('gives the company of `?presses` its lists, sent with nobody left out but the reader', async () => {
    const api = fakeParts('?fake&presses&own-statuses=warehouse', memory())!.api;
    const copy = await api.listFieldsCopy('');

    expect(copy.changed && copy.data.presses?.['order/prepared']).toEqual({
      ...DEMO_PRESSES['order/prepared'],
      without: [],
    });
  });
});
