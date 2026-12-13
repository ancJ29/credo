import {
  asShown,
  ATTEMPTS,
  cancelRequestSchema,
  dayCopy,
  type DeliveryRequest,
  type Driver,
  driversOf,
  documentNumberingSchema,
  ORDER_PREFIX,
  type Order,
  orderRoutes,
  GONE_CUSTOMER,
  goneProduct,
  priceLines,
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
import type { z } from 'zod';
import { declare, entered, personOf } from '../audit';
import { conflict, HttpError, parse } from '../errors';
import { newId } from '../ids';
import { cancelledRequest, closedDay, deliveriesOf, findRequest } from '../records/deliveries';
import { CUSTOMER_LIST, PRODUCT_LIST } from '../records/lists';
import { readOwnerId } from '../records/owner';
import { findOrder, ordersOf } from '../records/orders';
import { parsed, type TenantStorage } from '../records/records';
import { asOwner, readEmployee } from '../records/staff-list';
import { readSetup } from '../records/staff-records';
import {
  change,
  type Doc,
  mustFind,
  mustHold,
  readWhole,
  saveOver,
  type Step,
  type Whole,
} from '../records/whole';
import { registerListCopy } from './copies';
import { dayAndIdOf, dayOf, type Deps, paramsOf } from './request';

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

/** An order with the request it names, as everyone is shown it. */
async function shown(storage: TenantStorage, order: Order): Promise<Order> {
  const { request } = order;
  return asShown(
    order,
    request ? (await findRequest(storage, request.day, request.id))?.record : undefined,
  );
}

/** Only a draft is saved: any other is a 409 with the order as it is now. */
function mustBeDraft(found: Doc<Order>) {
  if (found.record.state !== 'draft') throw conflict(found);
}

/** A driver whose day is closed is sent nothing more for it. */
function mustBeOpen(day: Whole<DeliveryRequest>, driver: Driver) {
  if (closedDay(day, driver.id)) {
    throw new HttpError(400, 'Bad request', {
      details: 'a driver whose day is not closed for that day',
    });
  }
}

/** The office's orders: a day's copy, the same for everybody of the company, and an order added, saved,
 * confirmed, sent or cancelled. An order is one record of its day's list (`records/orders.ts`), its
 * request one of its own day's (`records/deliveries.ts`). Confirm and send write the order first and then
 * the request, and cancel writes the request first, so a stop between leaves a state that reads as it is
 * (`asShown`): an order that names a request which is not there, or is cancelled, has none. Each act
 * answers both, each as its list now holds it. */
export function registerOrderRoutes(app: FastifyInstance, deps: Deps) {
  const { now, forClient, signedIn, mustCan } = deps;

  registerListCopy(app, deps, dayCopy('orders', ':day'), (request) => ordersOf(dayOf(request)));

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
      const { put, copy } = await change(request, ordersOf(order.day), () => ({
        put: [order],
        answer: null,
      }));
      entry.target(order.id);
      entry.saved(null, order);
      return reply.status(201).send({ ...put[0], copy, request: null });
    },
  );

  app.put(
    orderRoutes.one(':day', ':id'),
    { ...forClient, config: { audit: 'order.save' } },
    async (request) => {
      const who = await signedIn(request);
      const entry = declare(request, personOf(who), paramsOf(request).id);
      mustCan(who, 'orders.canEdit');
      const body = parse(resaveOrderRequestSchema, request.body);
      const { day, id } = dayAndIdOf(request);
      const held = await findOrder(request.storage, { day, id });
      if (body.day !== day)
        throw new HttpError(400, 'Bad request', { details: 'day: the order’s own' });
      mustBeDraft(held);
      const { customer, lines, total } = await priced(request.storage, body, held.record.lines);
      const saved = await change(request, ordersOf(day), (list) => {
        mustBeDraft(mustFind(list, id));
        return saveOver(list, id, body.version, (found) => ({
          ...found,
          customer,
          lines,
          total,
          extra: body.extra,
        }));
      });
      return { ...entered(request, entry, saved), request: null };
    },
  );

  /** The request a confirm or a send makes, after the order that names it. The driver must be
   * there, not left and allowed to deliver, and the day not before the order's (400). One pressed again
   * after its answer was lost finds its order sent to that driver for that day, and both are answered as
   * they stand. */
  async function issue(request: FastifyRequest, confirming: boolean) {
    const who = await signedIn(request);
    const entry = declare(request, personOf(who), paramsOf(request).id);
    mustCan(who, 'orders.canEdit');
    const body = parse(sendOrderRequestSchema, request.body);
    const { storage } = request;
    const { day, id } = dayAndIdOf(request);
    const held = await findOrder(storage, { day, id });
    const order = held.record;
    const { request: sent } = await shown(storage, order);
    if (held.v !== body.version && sent?.driver.id === body.driverId && sent.day === body.day) {
      const standing = await change(request, ordersOf(day), (list) => ({
        answer: mustFind(list, id),
      }));
      const { answer, copy } = await change(request, deliveriesOf(sent.day), (list) => ({
        answer: mustFind(list, sent.id),
      }));
      return { ...entered(request, entry, standing), request: { ...answer, copy } };
    }
    const allowed = confirming
      ? order.state === 'draft'
      : order.state === 'confirmed' && sent === null;
    if (held.v !== body.version || !allowed) throw conflict(held);
    // A draft is confirmed only with the customer and the products it names still in the lists: an
    // order already confirmed keeps what it was made with, and a send again needs none of them.
    if (confirming) await mustStillHold(storage, order);
    const driver = await driverOf(storage, body.driverId);
    if (!driver || !sendableOn(day, body.day)) {
      throw new HttpError(400, 'Bad request', {
        details: 'a driver who delivers, on or after the order’s day',
      });
    }
    mustBeOpen(await readWhole(storage, deliveriesOf(body.day)), driver);
    const made: DeliveryRequest = {
      id: newId(),
      number: numberText(REQUEST_PREFIX, await nextNumber(storage, 'requests')),
      day: body.day,
      state: 'waiting',
      driver,
      order: { id, day, number: order.number },
      customer: order.customer,
      lines: order.lines,
      total: order.total,
      madeAt: now(),
      extra: {},
    };
    const link = { id: made.id, number: made.number, day: made.day, driver };
    const confirmed: Order = { ...order, state: 'confirmed', request: link };
    const first = await change(request, ordersOf(day), (list) => {
      mustHold(list, id, body.version);
      return { put: [confirmed], answer: null };
    });
    // The order stands confirmed from here, whatever becomes of its request.
    entry.saved(order, confirmed);
    // A day closed since it was read above takes no request: the order then names one that is not there.
    const second = await change(request, deliveriesOf(made.day), (list) => {
      mustBeOpen(list, driver);
      return { put: [made], answer: null };
    });
    return {
      ...first.put[0],
      copy: first.copy,
      request: { ...second.put[0], copy: second.copy },
    };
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
      const { day, id } = dayAndIdOf(request);
      const held = await findOrder(request.storage, { day, id });
      /** A draft or a confirmed order cancelled over the version read. */
      const cancelling = (list: Whole<Order>): Step<Order, Doc<Order>> => {
        const found = mustFind(list, id);
        if (found.v === body.version && !['draft', 'confirmed'].includes(found.record.state)) {
          throw conflict(found);
        }
        return saveOver(list, id, body.version, (order) => ({
          ...order,
          state: 'cancelled',
          request: null,
        }));
      };
      // Judged on the order alone before its request is touched.
      cancelling({ records: [held] });
      // The request is cancelled first, then the order: a stop between leaves a confirmed order whose
      // request is cancelled, which reads as having none. One delivered stands, and so does its order.
      const link = held.record.request;
      const withdrawn =
        link &&
        (await change(request, deliveriesOf(link.day), ({ records }) => {
          const live = records.find(({ record }) => record.id === link.id)?.record;
          if (live?.state === 'delivered') throw conflict(held);
          return { put: live?.state === 'waiting' ? [cancelledRequest(live)] : [], answer: null };
        }));
      const saved = await change(request, ordersOf(day), cancelling);
      const cancelled = withdrawn?.put[0];
      return {
        ...entered(request, entry, saved),
        request: cancelled ? { ...cancelled, copy: withdrawn.copy } : null,
      };
    },
  );
}
