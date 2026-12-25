import {
  DEFAULT_FLOW,
  deliveryRoutes,
  type FlowConfig,
  orderRoutes,
  type Presses,
  type PressList,
  savedOrderSchema,
  deliveryDocSchema,
} from '@credo/shared';
import { DEMO_OWN_STATUSES, DEMO_WAREHOUSE } from '@credo/shared/demo';
import { z } from 'zod';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { newId } from '../ids';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { GUARDS } from '../../tests/guards';
import { deliverWithPhoto, ordersTenant } from '../../tests/orders';
import { putPart } from '../../tests/settings';
import { movePerson } from '../../tests/tenant';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

/** The company's flow with the office's report of a delivery turned on. */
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
const SEES = { 'orders.canView': true, 'deliveries.canView': true };
const list = (named: Partial<PressList> = {}): PressList => ({
  departments: [],
  people: [],
  without: [],
  ...named,
});

/**
 * A company with the people a list tells apart: the office holds every right and is named nowhere;
 * `named` sees and is named; `member` and `leftOut` see and are of the department a list names, the second
 * left out of it; `blind` is named and may see nothing.
 */
async function tenant() {
  const w = await ordersTenant(cs);
  const named = await w.t.staff('NAMED', { own: SEES });
  const member = await w.t.staff('MEMBER', { own: SEES, department: {} });
  const leftOut = await w.t.staff('LEFT', { own: SEES });
  const blind = await w.t.staff('BLIND');
  const department = member.employee.department!;
  await movePerson(w.t.client, w.t.id, leftOut.employee.id, { department });
  const flow = (config: FlowConfig) => putPart(w.t.client, w.t.id, 'flow', config);
  const limit = (presses: Presses) => putPart(w.t.client, w.t.id, 'presses', presses);
  /** The records a press writes, as the store holds them, with their tags. */
  const records = async () =>
    (await w.t.client.listRecords(`tenant.${w.t.id}.`)).records
      .filter(({ key }) => /orders|deliveries|stock/.test(key))
      .map(({ key, tag }) => `${key}@${tag}`)
      .sort();
  return { w, named, member, leftOut, blind, department: department.id, flow, limit, records };
}
type Tenant = Awaited<ReturnType<typeof tenant>>;
type Call = Tenant['w']['office']['call'];
type Press = (call: Call) => ReturnType<Call['send']>;

/** A row of the table of presses: the company's flow, the steps the press asks, and a fresh record the
 * press would move, made by the office while no step is limited. */
type Row = {
  route: string;
  what: string;
  flow: FlowConfig;
  steps: string[];
  ready: (t: Tenant) => Promise<Press>;
};

const draft = async ({ w }: Tenant) => w.made();
const alone = async (t: Tenant) => {
  const made = await draft(t);
  return t.w.orderDoc(
    await t.w.office.call.send('POST', orderRoutes.confirm(made.record.id), { version: made.v }),
  );
};
const given = async (t: Tenant) => t.w.confirmed(await draft(t));
const noteOf = async (t: Tenant) => t.w.requestDoc((await given(t)).record.request!.id);
const post =
  (url: string, body: object): Press =>
  (call) =>
    call.send('POST', url, body);

const ROWS: Row[] = [
  {
    route: 'POST /api/orders/:id/confirm',
    what: 'a confirm with no driver',
    flow: DEFAULT_FLOW,
    steps: ['order/confirmed'],
    ready: async (t) => {
      const doc = await draft(t);
      return post(orderRoutes.confirm(doc.record.id), { version: doc.v });
    },
  },
  {
    route: 'POST /api/orders/:id/confirm',
    what: 'a confirm with a driver and a day',
    flow: DEFAULT_FLOW,
    steps: ['order/confirmed', 'request/waiting'],
    ready: async (t) => {
      const doc = await draft(t);
      return post(orderRoutes.confirm(doc.record.id), t.w.sendBody(doc));
    },
  },
  {
    route: 'POST /api/orders/:id/send',
    what: 'the give',
    flow: DEFAULT_FLOW,
    steps: ['request/waiting'],
    ready: async (t) => {
      const doc = await alone(t);
      return post(orderRoutes.send(doc.record.id), t.w.sendBody(doc));
    },
  },
  {
    route: 'POST /api/orders/:id/status',
    what: 'a move forward',
    flow: DEMO_WAREHOUSE,
    steps: ['order/prepared'],
    ready: async (t) => {
      const doc = await alone(t);
      return post(orderRoutes.status(doc.record.id), { version: doc.v, status: 'prepared' });
    },
  },
  {
    route: 'POST /api/orders/:id/status',
    what: 'a move back',
    flow: DEMO_WAREHOUSE,
    steps: ['order/confirmed'],
    ready: async (t) => {
      const doc = await alone(t);
      const moved = t.w.orderDoc(
        await t.w.office.call.send('POST', orderRoutes.status(doc.record.id), {
          version: doc.v,
          status: 'prepared',
        }),
      );
      return post(orderRoutes.status(doc.record.id), { version: moved.v, status: 'confirmed' });
    },
  },
  {
    route: 'POST /api/orders/:id/status',
    what: 'a plain move to the given step, which asks the give’s list',
    flow: GIVEN_ON_THE_WAY,
    steps: ['request/waiting'],
    ready: async (t) => {
      const doc = await alone(t);
      return post(orderRoutes.status(doc.record.id), { version: doc.v, status: 'on-the-way' });
    },
  },
  {
    route: 'POST /api/orders/:id/reopen',
    what: 'back to draft',
    flow: DEFAULT_FLOW,
    steps: ['order/draft'],
    ready: async (t) => {
      const doc = await alone(t);
      return post(orderRoutes.reopen(doc.record.id), { version: doc.v });
    },
  },
  {
    route: 'POST /api/orders/:id/cancel',
    what: 'a cancel',
    flow: DEFAULT_FLOW,
    steps: ['order/cancelled'],
    ready: async (t) => {
      const doc = await draft(t);
      return post(orderRoutes.cancel(doc.record.id), { version: doc.v });
    },
  },
  {
    route: 'POST /api/orders/:id/outside',
    what: 'the counter',
    flow: DEFAULT_FLOW,
    steps: ['order/fulfilled'],
    ready: async (t) => {
      const doc = await alone(t);
      return post(orderRoutes.outside(doc.record.id), {
        version: doc.v,
        outside: { how: 'counter' },
      });
    },
  },
  {
    route: 'POST /api/orders/:id/outside',
    what: 'a carrier that lands on a step of its own',
    flow: DEFAULT_FLOW,
    steps: ['order/shipped'],
    ready: async (t) => {
      const doc = await alone(t);
      return post(orderRoutes.outside(doc.record.id), {
        version: doc.v,
        outside: { how: 'carrier', carrier: 'GHN' },
      });
    },
  },
  {
    route: 'POST /api/orders/:id/outside',
    what: 'a carrier where the order keeps its step',
    flow: DEMO_WAREHOUSE,
    steps: ['request/waiting'],
    ready: async (t) => {
      const doc = await alone(t);
      return post(orderRoutes.outside(doc.record.id), {
        version: doc.v,
        outside: { how: 'carrier', carrier: 'GHN' },
      });
    },
  },
  {
    route: 'POST /api/orders/:id/outside-done',
    what: 'a carrier’s delivery',
    flow: DEFAULT_FLOW,
    steps: ['order/fulfilled'],
    ready: async (t) => {
      const doc = await alone(t);
      const sent = t.w.orderDoc(
        await t.w.office.call.send('POST', orderRoutes.outside(doc.record.id), {
          version: doc.v,
          outside: { how: 'carrier', carrier: 'GHN' },
        }),
      );
      return post(orderRoutes.outsideDone(doc.record.id), { version: sent.v });
    },
  },
  {
    route: 'POST /api/orders/:id/delivered',
    what: 'the office’s delivery',
    flow: OFFICE_ON,
    steps: ['request/delivered'],
    ready: async (t) => {
      const doc = await given(t);
      return post(orderRoutes.delivered(doc.record.id), { version: doc.v });
    },
  },
  {
    route: 'POST /api/deliveries/:id/cancel',
    what: 'a note cancelled',
    flow: DEFAULT_FLOW,
    steps: ['request/cancelled'],
    ready: async (t) => {
      const note = await noteOf(t);
      return post(deliveryRoutes.cancel(note.record.id), { version: note.v });
    },
  },
  {
    route: 'POST /api/deliveries/:id/status',
    what: 'a note’s move',
    flow: DEMO_OWN_STATUSES,
    steps: ['request/picked-up'],
    ready: async (t) => {
      const note = await noteOf(t);
      return post(deliveryRoutes.status(note.record.id), {
        version: note.v,
        status: 'picked-up',
      });
    },
  },
];

const at = (steps: string[], one: PressList): Presses =>
  Object.fromEntries(steps.map((step) => [step, one]));

describe('A press on a step a company’s list limits', () => {
  it('has a row for every route that asks a step, and no other', () => {
    const steps = Object.entries(GUARDS)
      .filter(([, rule]) => typeof rule === 'object' && 'step' in rule)
      .map(([route]) => route);

    expect([...new Set(ROWS.map(({ route }) => route))].sort()).toEqual(steps.sort());
  });

  let shared: Tenant;
  beforeAll(async () => {
    shared = await tenant();
  }, 30_000);

  it.each(ROWS)(
    'refuses $what ($route) to whoever its list does not let, writing nothing, and lets who it does',
    async (row) => {
      const t = shared;
      const { named, member, leftOut, blind, department, records } = t;
      /** A fresh record, its step's list saved once it is made. */
      const fresh = async (one: PressList) => {
        await t.limit({});
        await t.flow(row.flow);
        const press = await row.ready(t);
        await t.limit(at(row.steps, one));
        return press;
      };
      const press = await fresh(
        list({
          departments: [department],
          people: [named.employee.id, blind.employee.id],
          without: [leftOut.employee.id],
        }),
      );
      const before = await records();
      for (const who of [t.w.office, leftOut, blind]) {
        const reply = await press(who.call);
        expect(reply.statusCode, `${who.employee.code} ${reply.body}`).toBe(403);
      }
      expect(await records()).toEqual(before);

      // named without the right
      expect((await press(named.call)).statusCode).toBe(200);
      expect(await records()).not.toEqual(before);
      // of a department named
      const theirs = await fresh(list({ departments: [department] }));
      expect((await theirs(member.call)).statusCode).toBe(200);
      // nobody left, ids nobody holds included: the owner alone
      const owners = await fresh(list({ departments: [newId()], people: [newId()] }));
      expect((await owners(t.w.office.call)).statusCode).toBe(403);
      expect((await owners(member.call)).statusCode).toBe(403);
      expect((await owners(t.w.t.rootCall)).statusCode).toBe(200);
    },
    30_000,
  );

  it('asks both lists of a confirm that gives: a person on one alone is refused', async () => {
    const t = shared;
    await t.limit({});
    await t.flow(DEFAULT_FLOW);
    const doc = await draft(t);
    const press = post(orderRoutes.confirm(doc.record.id), t.w.sendBody(doc));
    const mine = list({ people: [t.named.employee.id] });
    const halves: Presses[] = [
      { 'order/confirmed': mine, 'request/waiting': list() },
      { 'order/confirmed': mine },
      { 'request/waiting': mine },
    ];
    for (const presses of halves) {
      await t.limit(presses);
      expect((await press(t.named.call)).statusCode).toBe(403);
    }
  });

  it('never asks a list of the driver’s own presses, nor of a step a rule follows', async () => {
    const t = shared;
    const { w } = t;
    const driver = w.driverTwo;
    const nobody = list();
    await t.limit({});
    await t.flow(DEMO_OWN_STATUSES);
    const phone = await w.t.staff('DRV-3', { department: { 'deliveries.canDeliver': true } });
    const sent = async () => {
      const order = await w.confirmed(await draft(t), phone);
      return w.requestDoc(order.record.request!.id);
    };
    const [moving, delivering, failing, reopening] = [
      await sent(),
      await sent(),
      await sent(),
      await w.confirmed(await draft(t), driver),
    ];
    await t.limit({
      'request/picked-up': nobody,
      'request/delivered': nobody,
      'request/cancelled': nobody,
      'order/fulfilled': nobody,
    });

    const moved = await phone.call.send('POST', deliveryRoutes.status(moving.record.id), {
      version: moving.v,
      status: 'picked-up',
    });
    expect(moved.statusCode).toBe(200);
    expect(
      (await deliverWithPhoto(phone.call, delivering.record.id, delivering.v)).statusCode,
    ).toBe(200);
    // the rule's step: the order is delivered because its note was, whoever "Đã giao" names
    expect(await w.storedOrder(delivering.record.order.id)).toMatchObject({ state: 'fulfilled' });
    const failed = await phone.call.send('POST', deliveryRoutes.fail(failing.record.id), {
      version: failing.v,
      reason: 'no one home',
    });
    expect(failed.statusCode).toBe(200);
    // and the note is cancelled with its order taken back, whoever "Hủy phiếu" names
    const back = await w.t.rootCall.send('POST', orderRoutes.reopen(reopening.record.id), {
      version: reopening.v,
    });
    expect(back.statusCode).toBe(200);
    expect(
      deliveryDocSchema
        .extend({ copy: z.unknown() })
        .parse(savedOrderSchema.extend({ request: z.unknown() }).parse(back.json()).request).record
        .state,
    ).toBe('cancelled');
  }, 30_000);

  it('lets no driver past their right: one it was taken from moves nothing a list does not give them', async () => {
    const t = shared;
    const { w } = t;
    await t.limit({});
    await t.flow(DEMO_OWN_STATUSES);
    const driver = await w.t.staff('DRV-4', { department: { 'deliveries.canDeliver': true } });
    const order = await w.confirmed(await draft(t), driver);
    const note = await w.requestDoc(order.record.request!.id);
    await movePerson(w.t.client, w.t.id, driver.employee.id, {
      permissions: { 'deliveries.canDeliver': false, 'deliveries.canView': true },
    });
    await t.limit({ 'order/draft': list() });

    const reply = await driver.call.send('POST', deliveryRoutes.status(note.record.id), {
      version: note.v,
      status: 'picked-up',
    });

    expect(reply.statusCode).toBe(403);
  });

  it('answers a company with no list as before: the 403 before a wrong body’s 400', async () => {
    const t = shared;
    const id = newId();
    const urls = ROWS.map(({ route }) => route.split(' ')[1].replace(':id', id));
    await t.limit({});
    for (const url of urls) {
      expect((await t.named.call.send('POST', url, {})).statusCode, url).toBe(403);
    }
    // with a list anywhere, the one who sees is let past to the body; who may not see is not
    await t.limit({ 'order/draft': list() });
    for (const url of urls) {
      expect((await t.named.call.send('POST', url, {})).statusCode, url).toBe(400);
      expect((await t.blind.call.send('POST', url, {})).statusCode, url).toBe(403);
    }
  });

  /** The warehouse's company, "Đã soạn hàng" given to nobody but the person named. */
  const PREPARED_LIMITED = { 'order/prepared': list() };
  const preparedGiven: FlowConfig = {
    ...DEMO_WAREHOUSE,
    kinds: {
      ...DEMO_WAREHOUSE.kinds,
      order: { ...DEMO_WAREHOUSE.kinds.order, given: 'on-the-way' },
    },
  };

  /** The five presses that may take an order past a step, each from an order at "Chờ kho". */
  const JUMPS: Row[] = [
    {
      route: 'POST /api/orders/:id/status',
      what: 'a move over the step',
      flow: DEMO_WAREHOUSE,
      steps: [],
      ready: async (t) => {
        const doc = await alone(t);
        return post(orderRoutes.status(doc.record.id), { version: doc.v, status: 'on-the-way' });
      },
    },
    {
      route: 'POST /api/orders/:id/outside',
      what: 'the counter',
      flow: DEMO_WAREHOUSE,
      steps: [],
      ready: async (t) => {
        const doc = await alone(t);
        return post(orderRoutes.outside(doc.record.id), {
          version: doc.v,
          outside: { how: 'counter' },
        });
      },
    },
    {
      route: 'POST /api/orders/:id/outside',
      what: 'a carrier',
      flow: DEMO_WAREHOUSE,
      steps: [],
      ready: async (t) => {
        const doc = await alone(t);
        return post(orderRoutes.outside(doc.record.id), {
          version: doc.v,
          outside: { how: 'carrier', carrier: 'GHN' },
        });
      },
    },
    {
      route: 'POST /api/orders/:id/send',
      what: 'a give that takes the order over the step',
      flow: preparedGiven,
      steps: [],
      ready: async (t) => {
        const doc = await alone(t);
        return post(orderRoutes.send(doc.record.id), t.w.sendBody(doc));
      },
    },
    {
      route: 'POST /api/orders/:id/confirm',
      what: 'a confirm with a driver that does',
      flow: preparedGiven,
      steps: [],
      ready: async (t) => {
        const doc = await draft(t);
        return post(orderRoutes.confirm(doc.record.id), t.w.sendBody(doc));
      },
    },
  ];

  it.each(JUMPS)(
    'refuses $what to who is not on the passed step’s list, writing nothing',
    async (row) => {
      const t = shared;
      const { named, records } = t;
      const fresh = async (presses: Presses) => {
        await t.limit({});
        await t.flow(row.flow);
        const press = await row.ready(t);
        await t.limit(presses);
        return press;
      };
      const press = await fresh(PREPARED_LIMITED);
      const before = await records();
      // the office holds every right of the press and is not on the list
      expect((await press(t.w.office.call)).statusCode).toBe(403);
      expect(await records()).toEqual(before);
      expect((await press(t.w.t.rootCall)).statusCode).toBe(200);

      const theirs = await fresh({ 'order/prepared': list({ people: [t.w.office.employee.id] }) });
      expect((await theirs(t.w.office.call)).statusCode).toBe(200);
      // on the passed list and on no other: the press's own right is still asked
      const without = await fresh({ 'order/prepared': list({ people: [named.employee.id] }) });
      expect((await without(named.call)).statusCode).toBe(403);
    },
    30_000,
  );

  it('lets a give that leaves the order at its step, and the warehouse still prepares while the note waits', async () => {
    const t = shared;
    const { w } = t;
    await t.limit({});
    await t.flow(DEMO_WAREHOUSE);
    const doc = await alone(t);
    await t.limit({ 'order/prepared': list({ people: [t.named.employee.id] }) });

    const gave = await w.office.call.send('POST', orderRoutes.send(doc.record.id), w.sendBody(doc));
    expect(gave.statusCode).toBe(200);
    const given = w.orderDoc(gave);
    expect(given.record.status).toBeUndefined();

    const prepared = await t.named.call.send('POST', orderRoutes.status(doc.record.id), {
      version: given.v,
      status: 'prepared',
    });
    expect(prepared.statusCode, prepared.body).toBe(200);
    expect(w.orderDoc(prepared).record).toMatchObject({
      status: 'prepared',
      request: { id: given.record.request!.id },
    });
  });

  it('asks nothing of a step back or a cancel over a limited step', async () => {
    const t = shared;
    const { w } = t;
    await t.limit({});
    await t.flow(DEMO_WAREHOUSE);
    const doc = await alone(t);
    const moved = w.orderDoc(
      await w.office.call.send('POST', orderRoutes.status(doc.record.id), {
        version: doc.v,
        status: 'on-the-way',
      }),
    );
    await t.limit(PREPARED_LIMITED);

    const back = await w.office.call.send('POST', orderRoutes.status(doc.record.id), {
      version: moved.v,
      status: 'confirmed',
    });
    expect(back.statusCode, back.body).toBe(200);
    const cancelled = await w.office.call.send('POST', orderRoutes.cancel(doc.record.id), {
      version: w.orderDoc(back).v,
    });
    expect(cancelled.statusCode).toBe(200);
    // a press on a version gone by is the conflict's, not a refusal of the steps
    const stale = await w.office.call.send('POST', orderRoutes.status(doc.record.id), {
      version: doc.v,
      status: 'on-the-way',
    });
    expect(stale.statusCode).toBe(409);
  });

  it('asks who moves a note forward, not its driver, the order’s steps the move passes', async () => {
    const t = shared;
    const { w, records } = t;
    const phone = await w.t.staff('DRV-5', { department: { 'deliveries.canDeliver': true } });
    const sent = async () => {
      await t.limit({});
      await t.flow(DEMO_WAREHOUSE);
      const doc = await alone(t);
      const order = w.orderDoc(
        await w.office.call.send('POST', orderRoutes.send(doc.record.id), w.sendBody(doc, phone)),
      );
      return { order, note: await w.requestDoc(order.record.request!.id) };
    };
    type Sent = Awaited<ReturnType<typeof sent>>;
    const pick = (call: Call, { note }: Sent) =>
      call.send('POST', deliveryRoutes.status(note.record.id), {
        version: note.v,
        status: 'picked-up',
      });

    const first = await sent();
    await t.limit(PREPARED_LIMITED);
    const before = await records();
    expect((await pick(w.office.call, first)).statusCode).toBe(403);
    expect(await records()).toEqual(before);
    expect((await pick(phone.call, first)).statusCode).toBe(200);

    const second = await sent();
    await t.limit(PREPARED_LIMITED);
    expect((await pick(w.t.rootCall, second)).statusCode).toBe(200);

    const third = await sent();
    await t.limit({ 'order/prepared': list({ people: [w.office.employee.id] }) });
    expect((await pick(w.office.call, third)).statusCode).toBe(200);

    // the landing step's own list is asked too
    const fourth = await sent();
    await t.limit({ 'order/on-the-way': list() });
    expect((await pick(w.office.call, fourth)).statusCode).toBe(403);

    // once the warehouse has prepared it, the office's move passes nothing
    const fifth = await sent();
    await t.limit({ 'order/prepared': list({ people: [t.named.employee.id] }) });
    const prepared = await t.named.call.send('POST', orderRoutes.status(fifth.order.record.id), {
      version: fifth.order.v,
      status: 'prepared',
    });
    expect(prepared.statusCode, prepared.body).toBe(200);
    expect((await pick(w.office.call, fifth)).statusCode).toBe(200);
  }, 30_000);
});
