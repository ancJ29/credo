import { buildApp } from '@credo/bff';
import { newId } from '@credo/bff/ids';
import { createClient, ROOT_NAME, settingsAsMade } from '@credo/bff/clients';
import { tenantStorage } from '@credo/bff/company-copy';
import { createSessions } from '@credo/bff/sessions';
import { readStaffSwitches, writeStaffSwitches } from '@credo/bff/staff-records';
import {
  type AddEmployeeReply,
  AUTH_HEADER,
  CLIENT_HEADER,
  closeRequestFor,
  type ConfigDoc,
  type CStorageClient,
  DEVICE_HEADER,
  deliveryRoutes,
  type PhotoAddressReply,
  type Driver as Deliverer,
  driverDay,
  driversOf,
  employeeRoutes,
  IMPORT_CALL_ROWS,
  listImportRoute,
  orderRoutes,
  type Reconciliation,
  reconciliationRoutes,
  recordKeys,
  ROUTES,
  type ListSetupDoc,
  type StaffSetupDoc,
  type StaffCopyData,
  type StaffSwitches,
  HOME_BOX,
  isMoving,
  storedClientSchema,
  storedUserSchema,
  COPIES_ROUTE,
  type CopiesReply,
  copyRoute,
  dayCopy,
  type SavedDelivery,
  type SavedOrder,
  type StoredClosedDays,
  type StoredOrders,
  type StoredCustomers,
  type StoredProducts,
  newFiledId,
} from '@credo/shared';
import {
  DEMO_CUSTOMER_FIELDS,
  DEMO_DELIVERY_PHOTOS,
  DEMO_PRODUCT_FIELDS,
} from '@credo/shared/demo';
import { companyConfig, companyLogo, staffSetupOf } from './company';
import { addDays, atMinute, daysBetween } from './days';
import { customersOf, productsOf } from './lists';
import { type Ledger, readLedger, SEED_BLOCKS, type SeedBlock, writeLedger } from './ledger';
import { movesTo, type OpenFate } from '../demo-status';
import { dueOn } from '../due';
import { FORGETTING_SINK, type PhotoSink, sendPicture } from '../running/photo-store';
import { allCopies, assertLedgerScenario, type MappedCopy } from './mapping';
import { openFateOf, plannedDeliveries, plannedOrders } from './orders';
import { closeOf } from './reconcile';
import { MANAGER, SCENARIOS, STAFF_SWITCHES } from './scenarios';
import { ANCHOR, dayEvents, type Person, staffAsOf, type StaffEvent } from './staff';

/** A first fill holds the last three weeks: this many days, the last of them yesterday. */
export const HISTORY_DAYS = 21;
const DEVICE = 'device-seed-0001';
/** The hour a session opens on a day, before its first event. */
const OPENING_MINUTE = 6 * 60;

export type Report = {
  code: string;
  status: 'ok' | 'refused' | 'missing';
  /** Whether this run did the copy's first fill. */
  filled: boolean;
  /** The days this run applied, in order. */
  days: string[];
  /** What was left as its users had it, one line each. */
  skipped: string[];
  note: string;
};

type Log = (line: string) => void;

/** The copies' routes alone are driven, through the BFF's own functions: no operator signs in, so no
 * passkey is ever checked against this address or challenge signed under this key. */
const NO_OPERATOR = { origin: 'http://localhost', serviceKey: 'the demo seed' };

/** The BFF's own code in this process, signed in as the copy's root by a session the BFF's
 * `createSessions` issues, its clock set by the caller to each event's time. No password is read,
 * made or shown for it. */
export function driverFor(
  storage: CStorageClient,
  tenantId: string,
  code: string,
  photos: PhotoSink,
) {
  let clock = 0;
  const now = () => clock;
  const app = buildApp({ storage, now, ...NO_OPERATOR, photoStore: photos.store, logger: false });
  const company = tenantStorage(storage, tenantId);
  const sessions = createSessions({
    storage: company,
    now,
    keyOf: recordKeys.tenant(tenantId).session,
  });
  let authId = '';
  /** The sessions issued to people of the copy during the day, by their id. */
  const people = new Map<string, string>();

  async function send(
    method: 'GET' | 'POST' | 'PUT',
    url: string,
    payload?: unknown,
    as: string = authId,
  ) {
    const reply = await app.inject({
      method,
      url,
      headers: { [CLIENT_HEADER]: code, [DEVICE_HEADER]: DEVICE, [AUTH_HEADER]: as },
      payload: payload as object | undefined,
    });
    return { status: reply.statusCode, json: () => reply.json<unknown>() };
  }
  /** A call that must succeed: any other answer stops the run. */
  async function must<T>(
    method: 'GET' | 'POST' | 'PUT',
    url: string,
    payload?: unknown,
    as?: string,
  ) {
    const reply = await send(method, url, payload, as);
    if (reply.status >= 300) {
      throw new Error(`the seed's ${method} ${url} answered ${reply.status}`);
    }
    return reply.json() as T;
  }
  return {
    photos,
    at: (ms: number) => void (clock = ms),
    send,
    must,
    async open(ms: number) {
      clock = ms;
      const root = storedUserSchema.parse(
        (await company.getRecord(recordKeys.tenant(tenantId).user(ROOT_NAME)))!.data,
      );
      authId = (await sessions.issue(DEVICE, ROOT_NAME, root.generation)).authId;
    },
    /** A session for a person of the copy, by their id, by the same issue as the root's and at the
     * clock's time: the sign-in record they were added with names its generation. None when they have
     * no sign-in record. No password is read, made or shown. */
    async sessionOf(id: string) {
      const held = people.get(id);
      if (held) return held;
      const found = await company.getRecord(recordKeys.tenant(tenantId).user(id));
      if (!found) return null;
      const user = storedUserSchema.parse(found.data);
      const issued = await sessions.issue(DEVICE, id, user.generation);
      people.set(id, issued.authId);
      return issued.authId;
    },
    /** The copy's switches, credo's record: written as the operator's route would where every one is
     * still off, as a company is made, and a copy whose operator has set one is left as it is. The
     * root's save cannot write them. */
    async keepSwitches(switches: StaffSwitches) {
      const held = await readStaffSwitches(company);
      if (!Object.values(held.switches).includes(true)) {
        await writeStaffSwitches(company, switches, held.version);
      }
    },
    async close() {
      await sessions.end(authId);
      for (const held of people.values()) await sessions.end(held);
      people.clear();
    },
  };
}
type Driver = ReturnType<typeof driverFor>;

/** Whether a client holds what the operator's create leaves and nothing else: its root, its
 * settings as `createClient` writes them (`startingConfig` under the index's name, whole, in the settings record), its
 * sign-in methods and switches all off (parts of that record), and sessions, which a root signing in leaves and nothing
 * sweeps, and sign-in waits, which one wrong name typed leaves. */
async function isFresh(
  storage: Pick<CStorageClient, 'listRecords'>,
  tenantId: string,
  name: string,
) {
  const keys = recordKeys.tenant(tenantId);
  const listed = await storage.listRecords(keys.all);
  return (
    !listed.more &&
    listed.records.every(
      ({ key, data }) =>
        key === keys.user(ROOT_NAME) ||
        key.startsWith(keys.session('')) ||
        key.startsWith(keys.signInWait('')) ||
        (key === keys.settings && settingsAsMade(data, name)),
    )
  );
}

type Units = { departments: Map<string, string>; positions: Map<string, string> };

/** Adds a person; a code already taken is what their users did first, and is left. */
async function addPerson(
  driver: Driver,
  units: Units,
  person: Person,
  skipped: string[],
  log: Log,
  code: string,
) {
  const departmentId = units.departments.get(person.department);
  const positionId = units.positions.get(person.position);
  if (!departmentId || !positionId) {
    skipped.push(`${person.code}: its department or position is no longer there`);
    log(`${code}: ${person.code}: its department or position is no longer there, left`);
    return;
  }
  const reply = await driver.send('POST', ROUTES.employees, {
    name: person.name,
    code: person.code,
    extra: person.extra,
    ...(person.personal ? { personal: person.personal } : {}),
    departmentId,
    positionId,
  });
  if (reply.status === 409) {
    skipped.push(`${person.code} is already there`);
    log(`${code}: ${person.code} is already there, left as it is`);
    // A fill cut after this person's add and before their archive: they are archived now.
    if (person.archived) await archivePerson(driver, person.code);
    return;
  }
  if (reply.status >= 300)
    throw new Error(`the seed's POST ${ROUTES.employees} answered ${reply.status}`);
  if (person.archived) {
    const added = reply.json() as AddEmployeeReply;
    await driver.must('POST', employeeRoutes.archive(added.employee.employee.id), {
      version: added.employee.version,
    });
  }
}

async function unitsOf(driver: Driver): Promise<Units> {
  const { setup } = await driver.must<StaffSetupDoc>('GET', ROUTES.staffSetup);
  return {
    departments: new Map(setup.departments.map((unit) => [unit.name, unit.id])),
    positions: new Map(setup.positions.map((unit) => [unit.name, unit.id])),
  };
}

/** The company's customers and products, through the root's two import routes, 100 rows a call, as
 * the app sends them. A code already there is what its users did first: skipped and named. Any
 * other refusal stops the run. */
async function addLists(driver: Driver, copy: MappedCopy, skipped: string[], log: Log) {
  const lists = {
    customers: customersOf(copy.client, copy.scenario),
    products: productsOf(copy.client, copy.scenario),
  };
  for (const kind of ['customers', 'products'] as const) {
    let added = 0;
    for (let from = 0; from < lists[kind].length; from += IMPORT_CALL_ROWS) {
      const sent = lists[kind].slice(from, from + IMPORT_CALL_ROWS);
      const { results } = await driver.must<{ results: { kind: string; reason?: string }[] }>(
        'POST',
        listImportRoute(kind),
        { rows: sent },
      );
      results.forEach((result, at) => {
        if (result.kind === 'added') {
          added++;
        } else if (result.reason === 'taken') {
          skipped.push(`${sent[at].code} is already in the ${kind}`);
          log(`${copy.code}: ${sent[at].code} is already in the ${kind}, left as it is`);
        } else {
          throw new Error(`the seed's ${kind} import refused ${sent[at].code}: ${result.reason}`);
        }
      });
    }
    log(`${copy.code}: ${added} ${kind} added`);
  }
}

/** The first fill: the company's settings, its staff setup, and its people as they stood on the
 * morning of `firstDay`, then its customers and products. A fill that stopped halfway is finished by the next run: what is there is
 * kept. */
async function fill(
  driver: Driver,
  copy: MappedCopy,
  firstDay: string,
  skipped: string[],
  log: Log,
) {
  const config = await driver.must<ConfigDoc>('GET', ROUTES.config);
  await driver.must('PUT', ROUTES.config, {
    config: companyConfig(copy.client, copy.company),
    version: config.version,
  });
  // The monogram is a picture of its own, saved through the route; one already there is kept.
  if (config.pictures.logo === null) {
    await driver.must('PUT', `${ROUTES.pictures}/logo`, {
      picture: companyLogo(copy.client, copy.company),
      version: null,
    });
  }
  const setup = await driver.must<StaffSetupDoc>('GET', ROUTES.staffSetup);
  if (setup.setup.departments.length === 0) {
    await driver.must('PUT', ROUTES.staffSetup, {
      setup: staffSetupOf(copy.scenario),
      version: setup.version,
    });
  }
  await driver.keepSwitches(STAFF_SWITCHES);
  // The customers' own fields the customers' values stand under, as the root sets them in Settings; a company that has some is left as it is.
  const customerSetup = await driver.must<ListSetupDoc>('GET', ROUTES.customerSetup);
  if (customerSetup.setup.customFields.length === 0) {
    await driver.must('PUT', ROUTES.customerSetup, {
      setup: { customFields: DEMO_CUSTOMER_FIELDS },
      version: customerSetup.version,
    });
  }
  // The same for the products' own fields (the brand and the weight).
  const productSetup = await driver.must<ListSetupDoc>('GET', ROUTES.productSetup);
  if (productSetup.setup.customFields.length === 0) {
    await driver.must('PUT', ROUTES.productSetup, {
      setup: { customFields: DEMO_PRODUCT_FIELDS },
      version: productSetup.version,
    });
  }
  const units = await unitsOf(driver);
  const people = staffAsOf(copy.client, copy.scenario, firstDay);
  for (const person of people) await addPerson(driver, units, person, skipped, log, copy.code);
  await addLists(driver, copy, skipped, log);
  log(`${copy.code}: filled as of ${firstDay}, ${people.length} people`);
}

/** The company's setup and its people, as the staff's copy answers them. */
const staffOf = async (driver: Driver) =>
  (await driver.must<{ data: StaffCopyData }>('GET', copyRoute('staff'))).data;

/** The delivery requests for a delivery day, each with its version, as the copies answer them. */
const deliveriesOn = async (driver: Driver, day: string) => ({
  records: await dueOn((held) => driver.must<CopiesReply>('POST', COPIES_ROUTE, { held }), day),
});

/** A delivery day's closed days, as their copy answers them. */
const closedDaysOn = async (driver: Driver, day: string) =>
  (await driver.must<{ data: StoredClosedDays }>('GET', copyRoute(dayCopy('closed-days', day))))
    .data.records;

/** The people an order may be sent to, worked out from the staff's copy as the app does. */
async function deliverersOf(driver: Driver): Promise<Deliverer[]> {
  const { setup, people } = await staffOf(driver);
  return driversOf(
    setup,
    people.map(({ employee }) => employee),
  );
}

/** Archives the person with this code if they are there and active. Says why not otherwise; only a
 * 409 or a 404 on the archive is a change by their users, any other answer stops the run. */
async function archivePerson(driver: Driver, code: string) {
  const found = (await staffOf(driver)).people.find(({ employee }) => employee.code === code);
  if (!found) return 'is not in the list';
  if (found.employee.archived) return 'has already left';
  const url = employeeRoutes.archive(found.employee.id);
  const reply = await driver.send('POST', url, { version: found.version });
  if ([409, 404].includes(reply.status)) return 'was changed by its users';
  if (reply.status >= 300) throw new Error(`the seed's POST ${url} answered ${reply.status}`);
  return null;
}

async function leave(
  driver: Driver,
  event: Extract<StaffEvent, { kind: 'leave' }>,
  skipped: string[],
  log: Log,
  code: string,
) {
  const why = await archivePerson(driver, event.code);
  if (why === null) return;
  skipped.push(`${event.code} ${why}`);
  log(`${code}: ${event.code} ${why}, left as it is`);
}

/** A call whose answer is read by status: its body when it succeeded, nothing when it was
 * refused by a 404 or a 409 (what its users did first). Any other refusal stops the run. */
async function unlessChanged<T>(
  call: Promise<{ status: number; json: () => unknown }>,
  what: string,
) {
  const reply = await call;
  if ([404, 409].includes(reply.status)) return null;
  if (reply.status >= 300) throw new Error(`the seed's ${what} answered ${reply.status}`);
  return reply.json() as T;
}

/** How far a day is applied. `until` is the moment of the run, for a day not yet over (`previewToday`): an event
 * after it is not made, and an order is made only if every one of its events up to its end here is
 * before it, so a run never leaves one half done. `known` is a day an earlier run previewed: what it
 * wrote is the seed's own, left without a word. */
type Within = { today: string; until?: number; known?: boolean };

/** What a day's orders did, for the log. */
type OrderStats = { saved: number; sent: number; cancelled: number; drafts: number };

/** One day's orders, saved at their times as the root: each is confirmed to a driver who delivers
 * (one leaving before the request's day is not chosen) and some are cancelled, as the day's plan
 * says. An order already in the day's list (the same customer at the same time) is what a
 * previous run or its users left, and is skipped and named; only a 404 or a 409 is a skip. */
async function dayOrders(
  driver: Driver,
  copy: MappedCopy,
  day: string,
  skipped: string[],
  log: Log,
  within: Within,
): Promise<OrderStats> {
  const stats: OrderStats = { saved: 0, sent: 0, cancelled: 0, drafts: 0 };
  const planned = plannedOrders(copy.client, copy.scenario, day);
  if (planned.length === 0) return stats;
  const { data: customers } = await driver.must<{ data: StoredCustomers }>(
    'GET',
    copyRoute('customers'),
  );
  const { data: products } = await driver.must<{ data: StoredProducts }>(
    'GET',
    copyRoute('products'),
  );
  const drivers = await deliverersOf(driver);
  const { data: orders } = await driver.must<{ data: StoredOrders }>(
    'GET',
    copyRoute(dayCopy('orders', day)),
  );
  const held = new Set(
    orders.records.map(
      ({ record }) => `${'code' in record.customer ? record.customer.code : ''}|${record.madeAt}`,
    ),
  );
  const leaving = new Map<string, Set<string>>();
  const leaversOn = (date: string) => {
    if (!leaving.has(date)) {
      const events = dayEvents(copy.client, copy.scenario, date);
      leaving.set(date, new Set(events.flatMap((e) => (e.kind === 'leave' ? [e.code] : []))));
    }
    return leaving.get(date)!;
  };
  // The ids of the drivers whose day is closed, by the day an order is sent for: read once, named once.
  const closedOn = new Map<string, Set<string>>();
  const closedFor = async (date: string) => {
    if (!closedOn.has(date)) {
      const closed = await closedDaysOn(driver, date);
      for (const { record } of closed) {
        log(`${copy.code}: ${record.driver.code}'s ${date} is closed, sent nothing`);
      }
      closedOn.set(date, new Set(closed.map(({ record }) => record.driver.id)));
    }
    return closedOn.get(date)!;
  };
  for (const plan of planned) {
    // the last event of the order's own, which must have come before the run's moment
    const ends = plan.outcome === 'cancelled' ? plan.cancelAt : plan.sentAt || plan.madeAt;
    if (within.until !== undefined && ends > within.until) continue;
    const customer = customers.records.find(({ record }) => record.code === plan.customer)?.record;
    const lines = plan.lines.map((line) => ({
      productId: products.records.find(({ record }) => record.code === line.product)?.record.id,
      quantity: line.quantity,
    }));
    if (!customer || lines.some((line) => line.productId === undefined)) {
      skipped.push(
        `an order of ${plan.customer} on ${day}: a customer or product is no longer there`,
      );
      log(
        `${copy.code}: an order of ${plan.customer} on ${day}: a customer or product is no longer there, left`,
      );
      continue;
    }
    if (held.has(`${plan.customer}|${plan.madeAt}`)) {
      if (!within.known && within.until === undefined) {
        skipped.push(`the order of ${plan.customer} on ${day} is already there`);
        log(
          `${copy.code}: the order of ${plan.customer} on ${day} is already there, left as it is`,
        );
      }
      continue;
    }
    const fate = openFateOf(copy.client, copy.scenario, plan, within.today);
    driver.at(plan.madeAt);
    // The fill is the page here: it makes the id from the day it files under, and the BFF's clock, handed
    // to each event's time, holds that day against its own as it holds a device's.
    const saved = await driver.must<SavedOrder>('POST', ROUTES.orders, {
      id: newFiledId('orders', day, newId()),
      customerId: customer.id,
      lines,
      extra: {},
      ...(fate?.urgent ? { urgent: true } : {}),
    });
    stats.saved++;
    if (plan.outcome === 'draft') {
      stats.drafts++;
      continue;
    }
    if (fate && !fate.given) {
      // not yet given a delivery note: confirmed at Mới and pressed on to its step, no driver and no day
      driver.at(plan.sentAt);
      if ((await openOrder(driver, saved, fate)) === null) {
        skipped.push(`${saved.record.number} was changed by its users before it was confirmed`);
        log(
          `${copy.code}: ${saved.record.number} was changed by its users before it was confirmed, left`,
        );
      } else {
        stats.sent++;
      }
      continue;
    }
    // A driver whose day is closed is sent nothing more for it (the BFF refuses with a 400): left
    // out, so the order goes to another driver, and the draw is as it was where nothing is closed.
    const closed = await closedFor(plan.sendFor);
    // A driver who leaves on any day from the one the order is made to the one it is sent for would not
    // be there to deliver it, so none of those days' leavers is drawn.
    const leaves = (code: string) => {
      for (let one = day; one <= plan.sendFor; one = addDays(one, 1)) {
        if (leaversOn(one).has(code)) return true;
      }
      return false;
    };
    const eligible = drivers.filter((one) => !leaves(one.code) && !closed.has(one.id));
    if (eligible.length === 0) {
      skipped.push(`${saved.record.number}: no driver who delivers, left a draft`);
      log(`${copy.code}: ${saved.record.number}: no driver who delivers, left a draft`);
      stats.drafts++;
      continue;
    }
    driver.at(plan.sentAt);
    const confirmed = fate
      ? await openOrder(driver, saved, fate, {
          id: newFiledId('deliveries', day, newId()),
          driverId: eligible[Math.floor(plan.driverDraw * eligible.length)].id,
          day: plan.sendFor,
        })
      : await unlessChanged<SavedOrder>(
          driver.send('POST', orderRoutes.confirm(saved.record.id), {
            id: newFiledId('deliveries', day, newId()),
            version: saved.v,
            driverId: eligible[Math.floor(plan.driverDraw * eligible.length)].id,
            day: plan.sendFor,
          }),
          `POST ${orderRoutes.confirm(saved.record.id)}`,
        );
    if (confirmed === null) {
      skipped.push(`${saved.record.number} was changed by its users before it was sent`);
      log(`${copy.code}: ${saved.record.number} was changed by its users before it was sent, left`);
      continue;
    }
    stats.sent++;
    if (plan.outcome === 'cancelled') {
      driver.at(plan.cancelAt);
      const cancelled = await unlessChanged<SavedOrder>(
        driver.send('POST', orderRoutes.cancel(saved.record.id), {
          version: confirmed.v,
        }),
        `POST ${orderRoutes.cancel(saved.record.id)}`,
      );
      if (cancelled === null) {
        skipped.push(`${saved.record.number} was changed by its users before it was cancelled`);
        log(
          `${copy.code}: ${saved.record.number} was changed by its users before it was cancelled, left`,
        );
      } else {
        stats.cancelled++;
      }
    }
  }
  log(
    `${copy.code}: ${day} orders: ${stats.saved} saved, ${stats.sent} sent, ${stats.cancelled} cancelled, ${stats.drafts} left drafts`,
  );
  return stats;
}

/**
 * An order of the default flow's open steps made as the office does: confirmed alone (Mới), pressed on to its step
 * and, where `give` is named, given its delivery note (the press "Tạo phiếu giao"), which keeps the step. Null where its
 * users changed it first (a 404 or a 409).
 */
async function openOrder(
  driver: Driver,
  saved: SavedOrder,
  fate: OpenFate,
  give?: { id: string; driverId: string; day: string },
): Promise<SavedOrder | null> {
  const route = (from: (id: string) => string) => from(saved.record.id);
  let at = await unlessChanged<SavedOrder>(
    driver.send('POST', route(orderRoutes.confirm), { version: saved.v }),
    `POST ${route(orderRoutes.confirm)}`,
  );
  for (const step of movesTo(fate.status)) {
    if (at === null) return null;
    at = await unlessChanged<SavedOrder>(
      driver.send('POST', route(orderRoutes.status), { version: at.v, status: step }),
      `POST ${route(orderRoutes.status)}`,
    );
  }
  if (at === null || give === undefined) return at;
  return await unlessChanged<SavedOrder>(
    driver.send('POST', route(orderRoutes.send), { ...give, version: at.v }),
    `POST ${route(orderRoutes.send)}`,
  );
}

/** What a day's deliveries did, for the log: how many, and the largest photo in bytes. */
type DeliveryStats = { delivered: number; largest: number };

/** The size of a photo's picture in bytes, from its data URL. */
const pictureBytes = (photo: string) => Buffer.from(photo.split(',')[1], 'base64').length;

/**
 * One day's requests delivered at their times, each by its own driver with one of the drawn
 * photos. Only the requests this seed sent are found: a request is the one the day's plan sent at
 * that time to that customer, so one its users made is never delivered. A request that is no
 * longer waiting, or whose driver the list of drivers no longer holds (left, or not allowed to
 * deliver), is skipped and named; any other refusal, a 401 or 403 included, stops the run.
 */
async function dayDeliveries(
  driver: Driver,
  copy: MappedCopy,
  day: string,
  skipped: string[],
  log: Log,
  within: Within,
): Promise<DeliveryStats> {
  const stats: DeliveryStats = { delivered: 0, largest: 0 };
  const planned = plannedDeliveries(copy.client, copy.scenario, day).filter(
    (plan) => within.until === undefined || plan.deliverAt <= within.until,
  );
  if (planned.length === 0) return stats;
  const { records } = await deliveriesOn(driver, day);
  const drivers = await deliverersOf(driver);
  const photos = [...new Set(Object.values(DEMO_DELIVERY_PHOTOS).flat())];
  for (const plan of planned) {
    // an order given its delivery note and left waiting at a step of the default flow is not delivered yet
    if (openFateOf(copy.client, copy.scenario, plan, within.today)?.given) continue;
    const doc = records.find(
      ({ record }) =>
        'code' in record.customer &&
        record.customer.code === plan.customer &&
        record.madeAt === plan.sentAt,
    );
    // A request before the copy's first day was never sent.
    if (!doc) continue;
    const { v: version, record: request } = doc;
    if (request.state !== 'waiting') {
      if (!within.known && within.until === undefined) {
        skipped.push(`${request.number} is already ${request.state}`);
        log(`${copy.code}: ${request.number} is already ${request.state}, left as it is`);
      }
      continue;
    }
    // A driver the seed reads as archived or no longer allowed to deliver is what their users
    // did; any other refusal, a broken session included, stops the run.
    if (!drivers.some((one) => one.id === request.driver.id)) {
      skipped.push(`${request.number}: its driver has left or may no longer deliver, left waiting`);
      log(
        `${copy.code}: ${request.number}: its driver has left or may no longer deliver, left waiting`,
      );
      continue;
    }
    driver.at(plan.deliverAt);
    const as = await driver.sessionOf(request.driver.id);
    if (as === null) throw new Error(`the seed found no sign-in record for ${request.driver.code}`);
    const photo = photos[Math.floor(plan.photoDraw * photos.length)];
    // The phone's order: ask where to send the picture, send it, then mark delivered.
    const kept = await sendPicture(driver.photos, photo, plan.deliverAt, async (body) => {
      const asked = await driver.must<PhotoAddressReply>(
        'POST',
        deliveryRoutes.photoAddress(request.id),
        body,
        as,
      );
      return asked.url;
    });
    const done = await unlessChanged<SavedDelivery>(
      driver.send('POST', deliveryRoutes.deliver(request.id), { version, photos: [kept] }, as),
      `POST ${deliveryRoutes.deliver(request.id)}`,
    );
    if (done === null) {
      skipped.push(`${request.number} was changed by its users`);
      log(`${copy.code}: ${request.number} was changed by its users, left`);
      continue;
    }
    stats.delivered++;
    stats.largest = Math.max(stats.largest, pictureBytes(photo));
  }
  log(
    `${copy.code}: ${day} deliveries: ${stats.delivered} delivered with a photo, largest ${stats.largest} bytes`,
  );
  return stats;
}

/** The code of the person who closes the copy's days: the manager of the department the scenario
 * names, who never leaves. */
function closerOf(copy: MappedCopy) {
  const { closer } = SCENARIOS[copy.scenario].reconciliation;
  const person = staffAsOf(copy.client, copy.scenario, ANCHOR).find(
    (one) => one.department === closer && one.position === MANAGER,
  )!;
  return person.code;
}

/**
 * One day's drivers' days closed at the day's end by the office's manager, each with the cash the
 * scenario's odds hand in. A driver's day with a request still waiting, or already closed, is
 * left as it is and named. Only a 404 or a 409 is a skip.
 */
async function dayCloses(
  driver: Driver,
  copy: MappedCopy,
  day: string,
  skipped: string[],
  log: Log,
) {
  const { records } = await deliveriesOn(driver, day);
  const already = await closedDaysOn(driver, day);
  const deliveries = records.map(({ record }) => record);
  // A driver whose requests were all cancelled has nothing to settle: only those with a request
  // that is delivered or still waiting are met.
  const drivers = [
    ...new Map(
      deliveries
        .filter((one) => one.state !== 'cancelled')
        .map((one) => [one.driver.id, one.driver]),
    ).values(),
  ].sort((a, b) => a.code.localeCompare(b.code));
  let closed = 0;
  let gaps = 0;
  let closerId: string | undefined;
  for (const one of drivers) {
    // A day closed already is pressed again with its stored cash and notes, as a page whose answer was lost would: the
    // close answers it as it stands and records the cash of any note no payment holds yet (the days closed before payments).
    const stored = already.find(({ record }) => record.driver.id === one.id)?.record;
    if (stored) {
      skipped.push(`${one.code}'s ${day} is already closed`);
      log(`${copy.code}: ${one.code}'s ${day} is already closed, its cash recorded where missing`);
    }
    const figures = driverDay(deliveries, one.id);
    if (!stored && figures.waiting.length > 0) {
      skipped.push(`${one.code}'s ${day} has a request still waiting, left open`);
      log(`${copy.code}: ${one.code}'s ${day} has a request still waiting, left open`);
      continue;
    }
    const { handedIn, at } = closeOf(copy.client, copy.scenario, day, one.code, figures.toCollect);
    driver.at(at);
    // The closer never leaves, so the copy's list holds them; their id is looked up once a day,
    // not once a driver (the staff list is a read of every person of the copy).
    closerId ??= (await staffOf(driver)).people.find(
      ({ employee }) => employee.code === closerOf(copy),
    )!.employee.id;
    const as = await driver.sessionOf(closerId);
    if (!as) {
      skipped.push(`${day}: the office manager has no sign-in, ${one.code}'s day left open`);
      log(`${copy.code}: ${day}: the office manager has no sign-in, ${one.code}'s day left open`);
      continue;
    }
    const url = reconciliationRoutes.close(day, one.id);
    const body = stored
      ? {
          delivered: stored.requests.map(({ id }) => id),
          waiting: [],
          handedIn: stored.handedIn,
        }
      : closeRequestFor(figures, handedIn);
    const result = await unlessChanged<Reconciliation>(
      driver.send('POST', url, body, as),
      `POST ${url}`,
    );
    if (result === null) {
      skipped.push(`${one.code}'s ${day} was changed by its users, left`);
      log(`${copy.code}: ${one.code}'s ${day} was changed by its users, left`);
      continue;
    }
    if (stored) continue;
    closed++;
    if (result.difference !== 0) gaps++;
  }
  log(`${copy.code}: ${day} closed: ${closed} drivers' days, ${gaps} with a gap`);
}

/**
 * Today, as far as the run's moment `now` goes, so a copy shown today looks like a company at work:
 * the orders of today's plan made, sent or cancelled by `now`, today's requests delivered whose time has
 * come, and with them the orders the plans of the days before made for the days ahead (they wait, sent to
 * a driver, for their day). Today is not a day of the ledger: it stays at yesterday. The next run applies
 * today as a day, whose plan is the same one, so what is here is found and left (an order by its customer
 * and its time, a request by its state), and the rest of the day is made then: nothing is written twice and
 * nothing here clashes. An order is made only whole (every event up to its end before `now`), so a day
 * never holds one half done. A run again the same day adds only what the moment has since passed.
 */
async function previewToday(
  driver: Driver,
  copy: MappedCopy,
  today: string,
  now: number,
  blocks: readonly SeedBlock[],
  log: Log,
) {
  // what a person left of the seed's own is not told again: this is the day's second look
  const quiet: string[] = [];
  await driver.open(atMinute(today, OPENING_MINUTE));
  try {
    await dayOrders(driver, copy, today, quiet, log, { today, until: now });
    if (blocks.includes('deliveries')) {
      await dayDeliveries(driver, copy, today, quiet, log, { today, until: now });
    }
  } finally {
    await driver.close();
  }
}

/**
 * Brings one mapped copy up to yesterday. A client with no ledger is filled only if it holds what
 * the operator's create left; the ledger is written first, so two runs cannot both start a fill.
 * Each missed day after the ledger's last is applied in order, the BFF's clock at each event's time,
 * and the ledger moves past a day only after the day is applied; a ledger that moved under the run
 * stops it. A change its users made wins: an event whose target they changed is skipped, named, and
 * only a 409 or a 404 is a skip.
 */
export async function applyCopy(
  storage: CStorageClient,
  copy: MappedCopy,
  today: string,
  log: Log = () => undefined,
  photos: PhotoSink = FORGETTING_SINK,
  /** The moment of the run, in milliseconds: given, today's own orders and deliveries up to it are made too (`previewToday`). */
  now?: number,
): Promise<Report> {
  const through = addDays(today, -1);
  const skipped: string[] = [];
  const days: string[] = [];
  let filled = false;
  const done = (status: Report['status'], note: string): Report => {
    log(`${copy.code}: ${note}`);
    return { code: copy.code, status, filled, days, skipped, note };
  };

  const index = await storage.getRecord(recordKeys.client(copy.code));
  if (!index) return done('missing', 'not on this service, left');
  const line = storedClientSchema.parse(index.data);
  const { id: tenantId, name, box = HOME_BOX } = line;
  if (isMoving(line)) {
    return done('refused', 'it is moving to another box, left, nothing written');
  }
  // The seed serves the home box alone (item 271): a copy moved off it is named and left, nothing
  // written, and no client over another box is made from here.
  if (box !== HOME_BOX) {
    return done('refused', `its line names box ${box}, and the seed serves the home box, left`);
  }
  const company = tenantStorage(storage, tenantId);

  let current = await readLedger(company, tenantId);
  if (!current) {
    if (!(await isFresh(company, tenantId, name))) {
      return done('refused', 'holds more than a new client does, left');
    }
    const firstDay = addDays(through, -(HISTORY_DAYS - 1));
    const first: Ledger = {
      client: copy.client,
      scenario: copy.scenario,
      firstDay,
      lastDay: addDays(firstDay, -1),
      filled: false,
      blocks: SEED_BLOCKS,
    };
    const tag = await writeLedger(company, tenantId, first, null);
    if (tag === null) return done('refused', 'another run holds it, left');
    current = { ledger: first, tag };
  }
  let { ledger, tag } = current;
  if (ledger.client !== copy.client) {
    return done('refused', `the ledger names client ${ledger.client}, the mapping ${copy.client}`);
  }
  try {
    assertLedgerScenario(copy.code, ledger.scenario);
  } catch (error) {
    return done('refused', (error as Error).message);
  }

  const missed = daysBetween(addDays(ledger.lastDay, 1), addDays(through, 1));

  const driver = driverFor(storage, tenantId, copy.code, photos);
  if (!ledger.filled) {
    await driver.open(atMinute(ledger.firstDay, OPENING_MINUTE));
    try {
      await fill(driver, copy, ledger.firstDay, skipped, log);
    } finally {
      await driver.close();
    }
    ledger = { ...ledger, filled: true };
    const next = await writeLedger(company, tenantId, ledger, tag);
    if (next === null) return done('refused', 'the ledger moved under the run, stopped');
    tag = next;
    filled = true;
  }
  const blocks: readonly SeedBlock[] = ledger.blocks ?? [];
  const delivered = { delivered: 0, largest: 0 };
  for (const day of missed) {
    await driver.open(atMinute(day, OPENING_MINUTE));
    try {
      const events = dayEvents(copy.client, copy.scenario, day);
      for (const event of events) {
        driver.at(event.at);
        if (event.kind === 'hire') {
          await addPerson(driver, await unitsOf(driver), event.person, skipped, log, copy.code);
        } else {
          await leave(driver, event, skipped, log, copy.code);
        }
      }
      log(`${copy.code}: ${day} applied, ${events.length} events`);
      // Each block needs the one before it: a day's orders, then the requests delivered, then the
      // drivers' days closed.
      // The first day a run applies may be the day the run before it previewed, as `today`.
      const known = day === missed[0];
      if (blocks.includes('orders'))
        await dayOrders(driver, copy, day, skipped, log, { today, known });
      if (blocks.includes('deliveries')) {
        const stats = await dayDeliveries(driver, copy, day, skipped, log, { today, known });
        delivered.delivered += stats.delivered;
        delivered.largest = Math.max(delivered.largest, stats.largest);
      }
      if (blocks.includes('reconciliations')) await dayCloses(driver, copy, day, skipped, log);
      if (blocks.includes('deliveries') && day === through) {
        driver.at(atMinute(addDays(day, 1), OPENING_MINUTE));
        const { records } = await deliveriesOn(driver, addDays(day, 1));
        const waiting = records.filter(({ record }) => record.state === 'waiting').length;
        log(`${copy.code}: ${waiting} requests wait for ${addDays(day, 1)}, today`);
      }
    } finally {
      await driver.close();
    }
    ledger = { ...ledger, lastDay: day };
    const next = await writeLedger(company, tenantId, ledger, tag);
    if (next === null) return done('refused', 'the ledger moved under the run, stopped');
    tag = next;
    days.push(day);
  }
  if (now !== undefined && ledger.filled && blocks.includes('orders')) {
    await previewToday(driver, copy, today, now, blocks, log);
  }
  if (delivered.delivered > 0) {
    log(
      `${copy.code}: ${delivered.delivered} requests delivered with a photo, the largest ${delivered.largest} bytes`,
    );
  }
  return done('ok', `up to ${through}`);
}

export type DemoCopy = MappedCopy & { rootPassword: string };

/**
 * What `pnpm demo` makes: each mapped copy (or one partner's) made by the operator's own create,
 * filled as of four days ago, then three daily runs to yesterday, so the morning's path runs on
 * every start. The root's first password is returned once, for the caller to show.
 */
export async function startDemo(
  storage: CStorageClient,
  today: string,
  now: () => number,
  partner?: string,
  photos?: PhotoSink,
): Promise<DemoCopy[]> {
  const chosen = allCopies().filter((copy) => partner === undefined || copy.partner === partner);
  if (chosen.length === 0) throw new Error('no copy in the mapping for that partner');
  return await Promise.all(
    chosen.map(async (copy) => {
      const made = await createClient(storage, {
        code: copy.code,
        name: copy.company,
        madeAt: now(),
      });
      if (made === 'taken') throw new Error(`${copy.code}: the service already holds it`);
      for (const back of [3, 2, 1, 0]) {
        // the last run is today's, which also makes today as far as the moment goes
        const report = await applyCopy(
          storage,
          copy,
          addDays(today, -back),
          undefined,
          photos,
          back === 0 ? now() : undefined,
        );
        if (report.status !== 'ok') throw new Error(`${copy.code}: ${report.note}`);
      }
      return { ...copy, rootPassword: made.password };
    }),
  );
}
