import {
  type ActivityClient,
  type ActivityEntry,
  addDays,
  COPIES_ROUTE,
  type CopiesReply,
  type DeliveryDoc,
  madeDaysFor,
  madeOn,
  asShown,
  closedDaysCopySchema,
  copyRoute,
  dayCopy,
  deliveriesCopySchema,
  deliveryRoutes,
  type Driver,
  listImportRoute,
  newestOrdersFirst,
  newFiledId,
  numberOrder,
  ordersCopySchema,
  orderRoutes,
  ROUTES,
  savedOrderSchema,
  storedDeliveriesSchema,
  storedOrdersSchema,
} from '@credo/shared';
import { expect } from 'vitest';
import { newId } from '../src/ids';
import { type RunningCStorage } from './c-storage';
import { staffTenant } from './staff';

/** What the old "see orders" gave: to see each of the four records, and the prices in them. */
const SEES_EVERY_RECORD = {
  'prices.canView': true,
  'customers.canView': true,
  'products.canView': true,
  'orders.canView': true,
  'deliveries.canView': true,
};
/** What the old "edit orders" gave: every add, change and cancel of the four records, beside seeing them. */
export const OFFICE_RIGHTS = {
  ...SEES_EVERY_RECORD,
  'customers.canCreate': true,
  'customers.canEdit': true,
  'products.canCreate': true,
  'products.canEdit': true,
  'orders.canCreate': true,
  'orders.canEdit': true,
  'orders.canDelete': true,
  'deliveries.canEdit': true,
  'deliveries.canDelete': true,
};

export const DAY = '2026-10-28';

/** An activity log that keeps what it is sent in `logged`. */
export function logTo(logged: ActivityEntry[]): ActivityClient {
  const none = () => Promise.resolve({ entries: [], next: null });
  return {
    mintToken: () => Promise.resolve('token'),
    readTarget: none,
    readActor: none,
    log: (entries) => {
      logged.push(...entries);
      return Promise.resolve();
    },
  };
}

type Record = { id: string; code: string };

/** A tenant with two customers, three products, an office person who may see and make orders, two
 * people who may deliver and the calls an orders test makes as any of them. */
export async function ordersTenant(
  cs: RunningCStorage,
  options: Parameters<typeof staffTenant>[1] = {},
) {
  const t = await staffTenant(cs, options);
  const imported = async <T extends Record>(route: 'customers' | 'products', rows: object[]) => {
    const reply = await t.rootCall.send('POST', listImportRoute(route), { rows });
    expect(reply.statusCode).toBe(200);
    return reply.json<{ results: { kind: string; record: T }[] }>().results.map((r) => r.record);
  };
  const [anh, lan] = await imported<Record>('customers', [
    { code: 'KH-1', name: 'Anh Hùng', extra: { phone: '0901 111 222', address: '12 Lê Lợi' } },
    { code: 'KH-2', name: 'Chị Lan', extra: {} },
  ]);
  const [cement, sand, fee] = await imported<Record>('products', [
    { code: 'VT-1', name: 'Xi măng', unit: 'bao', price: 95000, stocked: true, extra: {} },
    { code: 'VT-2', name: 'Cát xây', unit: 'm³', price: 320000, stocked: true, extra: {} },
    { code: 'DV-1', name: 'Phí vận chuyển', unit: 'lần', price: 50000, stocked: false, extra: {} },
  ]);
  const office = await t.staff('OFFICE', { department: OFFICE_RIGHTS });
  const viewer = await t.staff('VIEWER', { own: SEES_EVERY_RECORD });
  const driverOne = await t.staff(
    'DRV-1',
    { department: { 'deliveries.canDeliver': true } },
    {},
    { signedIn: false },
  );
  const driverTwo = await t.staff(
    'DRV-2',
    { department: { 'deliveries.canDeliver': true } },
    {},
    { signedIn: false },
  );
  const someone = await t.staff('NOBODY');

  const ids = {
    anh: anh.id,
    lan: lan.id,
    cement: cement.id,
    sand: sand.id,
    fee: fee.id,
  };
  /** A save as the page sends it: a customer and products by id, never a price. */
  const body = (over: object = {}) => {
    const { day = DAY, ...rest } = over as { day?: string };
    return {
      id: newFiledId('orders', day, newId()),
      customerId: ids.anh,
      lines: [
        { productId: ids.cement, quantity: 10 },
        { productId: ids.sand, quantity: 2 },
      ],
      extra: {},
      ...rest,
    };
  };
  /** A save again as the page sends it: the same, with no id (the order's is in the address). */
  const resaveBody = (over: Parameters<typeof body>[0] = {}) => {
    const { id: _id, ...rest } = body(over);
    return rest;
  };
  type Call = typeof office.call;
  const orderDoc = (reply: { statusCode: number; json: () => unknown }, status = 200) => {
    expect(reply.statusCode).toBe(status);
    return savedOrderSchema.parse(reply.json());
  };
  /** A draft made by the office. */
  const made = async (over: object = {}, call: Call = office.call) =>
    orderDoc(await call.send('POST', ROUTES.orders, body(over)), 201);
  const sendBody = (
    doc: { v: string; record: { day: string } },
    driver: { employee: { id: string } } = driverOne,
    over: object = {},
  ) => ({
    id: newFiledId('deliveries', DAY, newId()),
    version: doc.v,
    driverId: driver.employee.id,
    day: doc.record.day,
    ...over,
  });
  /** A draft confirmed and then given to a driver, the two presses a person makes: the send's reply, or the
   * confirm's where it is refused. `over` is the send's body changed. */
  const give = async (
    doc: { v: string; record: { id: string; day: string } },
    over: object = {},
    call: Call = office.call,
    driver = driverOne,
  ) => {
    const confirm = await call.send('POST', orderRoutes.confirm(doc.record.id), { version: doc.v });
    if (confirm.statusCode >= 300) return confirm;
    return await call.send(
      'POST',
      orderRoutes.send(doc.record.id),
      sendBody({ v: orderDoc(confirm).v, record: doc.record }, driver, over),
    );
  };
  /** A draft confirmed and given to a driver. */
  const confirmed = async (doc: Awaited<ReturnType<typeof made>>, driver = driverOne, over = {}) =>
    orderDoc(await give(doc, over, office.call, driver));
  const cancelled = async (doc: Pick<Awaited<ReturnType<typeof made>>, 'v' | 'record'>) =>
    orderDoc(
      await office.call.send('POST', orderRoutes.cancel(doc.record.id), {
        version: doc.v,
      }),
    );
  /** A day's deliveries, as the copy everybody of the company is sent holds them. */
  const deliveriesOn = async (day: string, call: Pick<Call, 'get'> = office.call) => {
    const reply = await call.get(copyRoute(dayCopy('deliveries', day)));
    expect(reply.statusCode).toBe(200);
    const copy = deliveriesCopySchema.parse(reply.json());
    return copy.changed ? copy.data : expect.unreachable('no version was sent');
  };
  /** The requests for a delivery day, from every list they may be filed in (`madeDaysFor`), as the copies
   * everybody of the company is sent hold them, in the order of their numbers. */
  const dueOn = async (day: string, call: Pick<Call, 'send'> = office.call) => {
    const names = madeDaysFor(day, addDays(DAY, 1)).map((made) => dayCopy('deliveries', made));
    const found: DeliveryDoc[] = [];
    for (let at = 0; at < names.length; at += 45) {
      const held = Object.fromEntries(names.slice(at, at + 45).map((name) => [name, '']));
      const reply = await call.send('POST', COPIES_ROUTE, { held });
      expect(reply.statusCode).toBe(200);
      for (const moved of Object.values(reply.json<CopiesReply>().moved)) {
        found.push(...storedDeliveriesSchema.parse(moved?.data).records);
      }
    }
    return found
      .filter(({ record }) => record.day === day)
      .sort((a, b) => numberOrder(a.record.number, b.record.number));
  };
  /** A delivery day's closed days, as the copy everybody of the company is sent holds them. */
  const closedOn = async (day: string, call: Pick<Call, 'get'> = office.call) => {
    const reply = await call.get(copyRoute(dayCopy('closed-days', day)));
    expect(reply.statusCode).toBe(200);
    const copy = closedDaysCopySchema.parse(reply.json());
    return copy.changed ? copy.data : expect.unreachable('no version was sent');
  };
  /** A delivery with its version, in the list of the day its id says it was made. */
  const requestDoc = async (id: string, call: Pick<Call, 'get'> = office.call) =>
    (await deliveriesOn(madeOn(id) as string, call)).records.find(
      ({ record }) => record.id === id,
    )!;
  /** A day's orders, as the copy everybody of the company is sent holds them. */
  const ordersOn = async (day: string, call: Pick<Call, 'get'> = office.call) => {
    const reply = await call.get(copyRoute(dayCopy('orders', day)));
    expect(reply.statusCode).toBe(200);
    const copy = ordersCopySchema.parse(reply.json());
    return copy.changed ? copy.data : expect.unreachable('no version was sent');
  };
  /** An order with its version, as a screen shows it from the day's copy and its request's. */
  const read = async (day: string, id: string, call: Pick<Call, 'get'> = office.call) => {
    const { v, record } = (await ordersOn(day, call)).records.find((one) => one.record.id === id)!;
    const live = record.request ? await requestDoc(record.request.id, call) : undefined;
    return { v, record: asShown(record, live?.record) };
  };
  /** A day's orders as the orders' page shows them, the later number first. */
  const shownOn = async (day: string, call: Pick<Call, 'get'> = office.call) => {
    const { records } = await ordersOn(day, call);
    const shown = await Promise.all(records.map(({ record }) => read(day, record.id, call)));
    return shown.map(({ record }) => record).sort(newestOrdersFirst);
  };
  /** An order as the store holds it, whatever its request says. */
  const storedOrder = async (id: string, day = DAY) =>
    (await ordersOn(day)).records.find(({ record }) => record.id === id)!.record;
  /** An order changed in the store as no route does it, or taken out of it. */
  const alterOrder = async (id: string, patch: object | null, day = DAY) => {
    const key = t.keys.orders(day);
    const held = (await t.client.getRecord(key))!;
    const list = storedOrdersSchema.parse(held.data);
    const records = list.records.flatMap((one) =>
      one.record.id !== id ? [one] : patch ? [{ ...one, record: { ...one.record, ...patch } }] : [],
    );
    await t.client.putRecord(key, { ...list, records }, held.tag);
  };
  const asDriver = (driver: { employee: { id: string; code: string; name: string } }): Driver => ({
    id: driver.employee.id,
    code: driver.employee.code,
    name: driver.employee.name,
  });
  return {
    t,
    ids,
    office,
    viewer,
    someone,
    driverOne,
    driverTwo,
    body,
    resaveBody,
    made,
    confirmed,
    cancelled,
    sendBody,
    give,
    read,
    ordersOn,
    shownOn,
    storedOrder,
    alterOrder,
    deliveriesOn,
    dueOn,
    closedOn,
    requestDoc,
    orderDoc,
    asDriver,
  };
}

/** A driver's delivery as the phone makes it: ask where to send the photo, then mark the request
 * delivered. The picture goes nowhere (no store is on the network); the answer is the deliver's. */
export async function deliverWithPhoto(
  call: {
    send: (method: 'POST', url: string, payload?: unknown) => Promise<{ statusCode: number }>;
  },
  id: string,
  version: string,
) {
  await call.send('POST', deliveryRoutes.photoAddress(id), PHOTO_ASK);
  return await call.send('POST', deliveryRoutes.deliver(id), { version });
}

/** The ask a phone makes for a photo of 10 bytes. */
export const PHOTO_ASK = { type: 'image/jpeg', bytes: 10 };
