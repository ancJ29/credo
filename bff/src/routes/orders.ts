import { isDeepStrictEqual } from 'node:util';
import {
  ATTEMPTS,
  addDays,
  cancelRequestSchema,
  type DeliveryRequest,
  type Driver,
  driversOf,
  daySchema,
  documentNumberingSchema,
  newestOrdersFirst,
  ORDER_LIST_DAYS,
  ORDER_PREFIX,
  type Order,
  type OrderDoc,
  orderRoutes,
  orderSchema,
  GONE_CUSTOMER,
  goneProduct,
  priceLines,
  type Put,
  recordKeys,
  REQUEST_PREFIX,
  ROUTES,
  numberText,
  firstSaveOrderRequestSchema,
  resaveOrderRequestSchema,
  saveOrderRequestSchema,
  sendableOn,
  sendOrderRequestSchema,
} from '@credo/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { declare, personOf } from '../audit';
import { conflict, HttpError, parse } from '../errors';
import { newId } from '../ids';
import { cancelledRequest, closedDay, deliveriesOf, findRequest } from '../records/deliveries';
import { CUSTOMER_LIST, PRODUCT_LIST } from '../records/lists';
import { readOwnerId } from '../records/owner';
import { parsed, recordTools, type TenantStorage } from '../records/records';
import { asOwner, readEmployee } from '../records/staff-list';
import { readSetup } from '../records/staff-records';
import { change, readWhole, type Whole } from '../records/whole';
import { dayAndIdOf, type Deps, paramsOf } from './request';

const notFound = () => new HttpError(404, 'Not found');

/** The order as the page shows it, given the request it names (if that is there): the request
 * only while it waits or is delivered, and a confirmed order whose request is delivered reads
 * fulfilled, whether or not the write that fulfils it was made. */
const asShown = (order: Order, live: DeliveryRequest | undefined): Order => {
  if (!order.request) return order;
  if (live?.state === 'waiting') return order;
  if (live?.state === 'delivered') {
    return order.state === 'confirmed' ? { ...order, state: 'fulfilled' } : order;
  }
  return { ...order, request: null };
};

async function shown(storage: TenantStorage, order: Order): Promise<Order> {
  if (!order.request) return order;
  const live = await findRequest(storage, order.request.day, order.request.id);
  return asShown(order, live?.record);
}

async function readOrder(storage: TenantStorage, day: string, id: string) {
  const found = await storage.getRecord(recordKeys.tenant(storage.tenantId).order(day, id));
  return found ? { order: parsed(orderSchema, 'an order', found), tag: found.tag } : null;
}

/** The order named by the route, or a 404. */
async function mustFindOrder(request: FastifyRequest) {
  const { day, id } = dayAndIdOf(request);
  const found = await readOrder(request.storage, day, id);
  if (!found) throw notFound();
  return found;
}

const orderDoc = async (storage: TenantStorage, day: string, id: string): Promise<OrderDoc> => {
  const found = (await readOrder(storage, day, id)) as NonNullable<
    Awaited<ReturnType<typeof readOrder>>
  >;
  return { order: await shown(storage, found.order), version: found.tag };
};

/** The next number of a kind, raised in the numbering record over the tag it was read at before
 * any record carries it; a record that moved is read again, a few times at most (503). A number
 * lost to a failed write is never given again. */
async function nextNumber(storage: TenantStorage, kind: 'orders' | 'requests') {
  const key = recordKeys.tenant(storage.tenantId).documentNumbering;
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const found = await storage.getRecord(key);
    const held = found
      ? parsed(documentNumberingSchema, 'the numbering', found)
      : { orders: 0, requests: 0 };
    const given = held[kind] + 1;
    const saved = await storage.putRecord(key, { ...held, [kind]: given }, found?.tag ?? null);
    if (saved !== 'moved') return given;
  }
  throw new HttpError(503, 'Service unavailable');
}

/** The customer of this id in the company's list as it stands, or none. */
async function customerOf(storage: TenantStorage, id: string) {
  const { records } = await readWhole(storage, CUSTOMER_LIST);
  return records.find(({ record }) => record.id === id)?.record;
}

/** The company's products as their list stands. */
async function productsOf(storage: TenantStorage) {
  return (await readWhole(storage, PRODUCT_LIST)).records.map(({ record }) => record);
}

/** The customer and the lines of a save, priced by the app from the two lists as they stand. An id
 * the company lacks, or a total too large, is a 400. */
async function priced(
  storage: TenantStorage,
  body: z.infer<typeof saveOrderRequestSchema>,
  held: readonly { productId: string; code: string }[] = [],
) {
  const [customer, products] = await Promise.all([
    customerOf(storage, body.customerId),
    productsOf(storage),
  ]);
  const lines = priceLines(body.lines, products);
  // A customer or a product the lists lack (deleted, or never there) is named, so the page can say which is gone.
  if (!customer) throw new HttpError(400, 'Bad request', { details: GONE_CUSTOMER });
  if (lines.kind === 'unknown') {
    throw new HttpError(400, 'Bad request', {
      details: goneProduct(
        lines.productId,
        held.find((line) => line.productId === lines.productId)?.code,
      ),
    });
  }
  if (lines.kind !== 'priced') {
    throw new HttpError(400, 'Bad request', { details: 'a customer and products of the lists' });
  }
  return { customer, lines: lines.lines, total: lines.total };
}

/** A draft's customer and each product of its lines are still in the lists, else a 400 that names the first one gone. */
async function mustStillHold(storage: TenantStorage, order: Order) {
  if (!(await customerOf(storage, order.customer.id))) {
    throw new HttpError(400, 'Bad request', { details: GONE_CUSTOMER });
  }
  const held = new Set((await productsOf(storage)).map((product) => product.id));
  const gone = order.lines.find((line) => !held.has(line.productId));
  if (gone) {
    throw new HttpError(400, 'Bad request', { details: goneProduct(gone.productId, gone.code) });
  }
}

/** The person of this id, where the office may name them as a driver (`driversOf`), or none. */
async function driverOf(storage: TenantStorage, id: string): Promise<Driver | undefined> {
  const [{ setup }, ownerId, person] = await Promise.all([
    readSetup(storage),
    readOwnerId(storage),
    readEmployee(storage, id),
  ]);
  return person ? driversOf(setup, [asOwner(person, ownerId)])[0] : undefined;
}

/** A driver whose day is closed is sent nothing more for it. */
function mustBeOpen(day: Whole<DeliveryRequest>, driver: Driver) {
  if (closedDay(day, driver.id)) {
    throw new HttpError(400, 'Bad request', {
      details: 'a driver whose day is not closed for that day',
    });
  }
}

/** The office's orders: listed, added, read, saved, and confirmed, sent or cancelled. An order is one
 * record under its day and id, its request one of its day's list (`records/deliveries.ts`). Confirm and
 * send write the order first and then the request, and cancel writes the request first, so a stop
 * between leaves a state the next read shows as it is: an order that names a request which is not
 * there, or not waiting, reads as having none. */
export function registerOrderRoutes(app: FastifyInstance, deps: Deps) {
  const { now, forClient, signedIn, mustCan } = deps;

  app.get(ROUTES.orders, forClient, async (request) => {
    mustCan(await signedIn(request), 'orders.canView');
    const query = parse(
      z
        .strictObject({ from: daySchema, to: daySchema })
        .refine(
          ({ from, to }) => from <= to && addDays(from, ORDER_LIST_DAYS - 1) >= to,
          'at most 7 days, in order',
        ),
      request.query,
    );
    const orders: Order[] = [];
    for (let day = query.from; day <= query.to; day = addDays(day, 1)) {
      const dayList = await recordTools(request.storage).every(
        recordKeys.tenant(request.tenantId).orderDayPrefix(day),
        orderSchema,
        'order',
      );
      orders.push(...dayList.map((one) => one.record));
    }
    // A request is looked up once for each day orders name, not once for each order.
    const days = [...new Set(orders.flatMap((one) => (one.request ? [one.request.day] : [])))];
    const lists = await Promise.all(
      days.map((day) => readWhole(request.storage, deliveriesOf(day))),
    );
    const lives = new Map(
      lists.flatMap(({ records }) => records.map(({ record }) => [record.id, record])),
    );
    const shownOrders = orders.map((one) => asShown(one, lives.get(one.request?.id ?? '')));
    return { orders: shownOrders.sort(newestOrdersFirst) };
  });

  app.post(
    ROUTES.orders,
    { ...forClient, config: { audit: 'order.create' } },
    async (request, reply) => {
      const who = await signedIn(request);
      const entry = declare(request, personOf(who));
      mustCan(who, 'orders.canCreate');
      const body = parse(firstSaveOrderRequestSchema, request.body);
      const { customer, lines, total } = await priced(request.storage, body);
      const given = await nextNumber(request.storage, 'orders');
      const order: Order = {
        id: newId(),
        number: numberText(ORDER_PREFIX, given),
        day: body.day,
        state: 'draft',
        customer,
        lines,
        total,
        request: null,
        madeAt: now(),
        extra: body.extra,
      };
      await recordTools(request.storage).writeNew(
        recordKeys.tenant(request.tenantId).order(order.day, order.id),
        order,
      );
      entry.target(order.id);
      entry.saved(null, order);
      return reply.status(201).send(await orderDoc(request.storage, order.day, order.id));
    },
  );

  app.get(orderRoutes.one(':day', ':id'), forClient, async (request) => {
    mustCan(await signedIn(request), 'orders.canView');
    const { order, tag } = await mustFindOrder(request);
    return { order: await shown(request.storage, order), version: tag };
  });

  app.put(
    orderRoutes.one(':day', ':id'),
    { ...forClient, config: { audit: 'order.save' } },
    async (request) => {
      const who = await signedIn(request);
      const entry = declare(request, personOf(who), paramsOf(request).id);
      mustCan(who, 'orders.canEdit');
      const body = parse(resaveOrderRequestSchema, request.body);
      const found = await mustFindOrder(request);
      const { day, id } = found.order;
      if (body.day !== day)
        throw new HttpError(400, 'Bad request', { details: 'day: the order’s own' });
      if (found.tag !== body.version || found.order.state !== 'draft') {
        throw conflict(await orderDoc(request.storage, day, id));
      }
      const { customer, lines, total } = await priced(request.storage, body, found.order.lines);
      const changed: Order = { ...found.order, customer, lines, total, extra: body.extra };
      const key = recordKeys.tenant(request.tenantId).order(day, id);
      let outcome: Put;
      try {
        outcome = await request.storage.putRecord(key, changed, found.tag);
      } catch (error) {
        // The write may have landed with its answer lost: the record stored is exactly the one built
        // here, state and request included, or the failure stands. A rival's confirm differs in both.
        // a re-read that fails too leaves the write's failure standing, as the lists' recovery does
        const stored = await readOrder(request.storage, day, id).catch(() => null);
        if (stored !== null && isDeepStrictEqual(stored.order, changed)) {
          entry.saved(found.order, changed);
          return await orderDoc(request.storage, day, id);
        }
        throw error;
      }
      if (outcome === 'moved') throw conflict(await orderDoc(request.storage, day, id));
      entry.saved(found.order, changed);
      return await orderDoc(request.storage, day, id);
    },
  );

  /** The request a confirm or a send makes, after the order that names it. The driver must be
   * there, not left and allowed to deliver, and the day not before the order's (400). */
  async function issue(request: FastifyRequest, confirming: boolean) {
    const who = await signedIn(request);
    const entry = declare(request, personOf(who), paramsOf(request).id);
    mustCan(who, 'orders.canEdit');
    const body = parse(sendOrderRequestSchema, request.body);
    const found = await mustFindOrder(request);
    const { order } = found;
    const current = await shown(request.storage, order);
    const allowed = confirming
      ? order.state === 'draft'
      : order.state === 'confirmed' && current.request === null;
    if (found.tag !== body.version || !allowed) {
      throw conflict({ order: current, version: found.tag });
    }
    // A draft is confirmed only with the customer and the products it names still in the lists: an
    // order already confirmed keeps what it was made with, and a send again needs none of them.
    if (confirming) await mustStillHold(request.storage, order);
    const driver = await driverOf(request.storage, body.driverId);
    if (!driver || !sendableOn(order.day, body.day)) {
      throw new HttpError(400, 'Bad request', {
        details: 'a driver who delivers, on or after the order’s day',
      });
    }
    mustBeOpen(await readWhole(request.storage, deliveriesOf(body.day)), driver);
    const made: DeliveryRequest = {
      id: newId(),
      number: numberText(REQUEST_PREFIX, await nextNumber(request.storage, 'requests')),
      day: body.day,
      state: 'waiting',
      driver,
      order: { id: order.id, day: order.day, number: order.number },
      customer: order.customer,
      lines: order.lines,
      total: order.total,
      madeAt: now(),
      extra: {},
    };
    const link = { id: made.id, number: made.number, day: made.day, driver };
    const confirmed: Order = { ...order, state: 'confirmed', request: link };
    if (
      (await request.storage.putRecord(
        recordKeys.tenant(request.tenantId).order(order.day, order.id),
        confirmed,
        found.tag,
      )) === 'moved'
    ) {
      throw conflict(await orderDoc(request.storage, order.day, order.id));
    }
    // A day closed since it was read above takes no request: the order then names one that is not there.
    await change(request, deliveriesOf(made.day), (list) => {
      mustBeOpen(list, driver);
      return { put: [made], answer: null };
    });
    entry.saved(order, confirmed);
    return await orderDoc(request.storage, order.day, order.id);
  }

  app.post(
    orderRoutes.confirm(':day', ':id'),
    { ...forClient, config: { audit: 'order.confirm' } },
    (request) => issue(request, true),
  );
  app.post(
    orderRoutes.send(':day', ':id'),
    { ...forClient, config: { audit: 'order.send' } },
    (request) => issue(request, false),
  );

  app.post(
    orderRoutes.cancel(':day', ':id'),
    { ...forClient, config: { audit: 'order.cancel' } },
    async (request) => {
      const who = await signedIn(request);
      const entry = declare(request, personOf(who), paramsOf(request).id);
      mustCan(who, 'orders.canDelete');
      const body = parse(cancelRequestSchema, request.body);
      const found = await mustFindOrder(request);
      const { order } = found;
      const theirs = async () => conflict(await orderDoc(request.storage, order.day, order.id));
      if (
        found.tag !== body.version ||
        order.state === 'cancelled' ||
        order.state === 'fulfilled'
      ) {
        throw await theirs();
      }
      // The request is cancelled first, then the order: a stop between leaves a confirmed order whose
      // request is cancelled, which reads as having none. One delivered stands, and so does its order.
      if (order.request) {
        const { id, day } = order.request;
        const { answer: delivered } = await change(request, deliveriesOf(day), ({ records }) => {
          const live = records.find(({ record }) => record.id === id)?.record;
          return {
            put: live?.state === 'waiting' ? [cancelledRequest(live)] : [],
            answer: live?.state === 'delivered',
          };
        });
        if (delivered) throw await theirs();
      }
      const cancelled: Order = { ...order, state: 'cancelled', request: null };
      if (
        (await request.storage.putRecord(
          recordKeys.tenant(request.tenantId).order(order.day, order.id),
          cancelled,
          found.tag,
        )) === 'moved'
      ) {
        throw await theirs();
      }
      entry.saved(order, cancelled);
      return await orderDoc(request.storage, order.day, order.id);
    },
  );
}
