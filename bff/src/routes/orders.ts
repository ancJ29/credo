import {
  asShown,
  ATTEMPTS,
  cancelRequestSchema,
  DAY_CLOSED,
  dayCopy,
  type CopyMoved,
  type DeliveryRequest,
  type Driver,
  driversOf,
  documentNumberingSchema,
  GIVEN_MAX,
  madeOn,
  ORDER_PREFIX,
  orderAddedAs,
  type Order,
  orderRoutes,
  GONE_CUSTOMER,
  goneProduct,
  priceLines,
  moveStatusRequestSchema,
  recordKeys,
  REQUEST_PREFIX,
  ROUTES,
  numberText,
  firstSaveOrderRequestSchema,
  resaveOrderRequestSchema,
  saveOrderRequestSchema,
  sendableOn,
  sendOrderRequestSchema,
  statusOf,
  FLOW_KINDS,
} from '@credo/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { z } from 'zod';
import { entered, pressedAgain } from '../audit';
import { conflict, HttpError, parse } from '../errors';
import { entryOf, guarded, right } from '../guard';
import { closedDayOf } from '../records/closed-days';
import { findRequest } from '../records/deliveries';
import { readFlow } from '../records/flow';
import { flowAct } from '../records/flow-act';
import { CUSTOMER_LIST, PRODUCT_LIST } from '../records/lists';
import { readOwnerId } from '../records/owner';
import { findFiled, listOf, mustBeToday } from '../records/filed';
import { ordersOf } from '../records/orders';
import { parsed, type TenantStorage } from '../records/records';
import { asOwner, readEmployee } from '../records/staff-list';
import { readSetup } from '../records/staff-records';
import {
  change,
  changeAll,
  type Doc,
  movedOf,
  mustFind,
  mustHold,
  readWhole,
  saveOver,
  type Step,
  type Whole,
} from '../records/whole';
import { registerListCopy } from './copies';
import { dayOf, filedIdOf, type Deps } from './request';

/** The numbering record as it stands, and the tag it was read at (none before the first number). */
async function readNumbering(storage: TenantStorage) {
  const key = recordKeys.tenant(storage.tenantId).documentNumbering;
  const found = await storage.getRecord(key);
  const held = found
    ? parsed(documentNumberingSchema, 'the numbering', found)
    : { orders: 0, requests: 0 };
  return { key, tag: found?.tag ?? null, held };
}

/** The next number of a kind, raised in the numbering record over the tag it was read at before
 * any record carries it; a record that moved is read again, a few times at most (503). A number
 * lost to a failed write is never given again. An order's add has the number it was given kept with its
 * id and day, in the same write, the last `GIVEN_MAX` of them: so one id has one number for good, and an
 * id seen again, by a retry or by a press at the same moment, is given what it was. */
async function nextNumber(
  storage: TenantStorage,
  kind: 'orders' | 'requests',
  add?: { id: string; day: string },
) {
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const { key, tag, held } = await readNumbering(storage);
    const standing = add && held.given?.find(({ id }) => id === add.id);
    if (standing) return standing;
    const number = held[kind] + 1;
    const given = add && [...(held.given ?? []), { ...add, number }].slice(-GIVEN_MAX);
    const saved = await storage.putRecord(
      key,
      { ...held, [kind]: number, ...(given ? { given } : {}) },
      tag,
    );
    if (saved !== 'moved') return { number };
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
  return asShown(order, request ? (await findRequest(storage, request.id))?.record : undefined);
}

/** Only a draft is saved: any other is a 409 with the order as it is now. */
function mustBeDraft(found: Doc<Order>) {
  if (found.record.state !== 'draft') throw conflict(found);
}

/** A driver whose day is closed is sent nothing more for it. A day closed after this look takes the
 * request all the same: it stays waiting on a closed day, which can be cancelled and never delivered. */
async function mustBeOpen(storage: TenantStorage, day: string, driver: Driver) {
  if (await closedDayOf(storage, day, driver.id)) {
    throw new HttpError(400, 'Bad request', { details: DAY_CLOSED });
  }
}

/** The office's orders: a day's copy, the same for everybody of the company, and an order added, saved,
 * confirmed, sent or cancelled. An order is one record of its day's list (`records/orders.ts`), its
 * request one of its own day's (`records/deliveries.ts`). Confirm and send write the order first and then
 * the request, and cancel writes the request first, so a stop between leaves a state that reads as it is
 * (`asShown`): an order that names a request which is not there, or is cancelled, has none. Each act
 * answers both, each as its list now holds it. */
export function registerOrderRoutes(
  app: FastifyInstance,
  { now, dateNow }: Pick<Deps, 'now'> & { dateNow: () => number },
) {
  registerListCopy(app, dayCopy('orders', ':day'), (request) => ordersOf(dayOf(request)));

  app.post(
    ROUTES.orders,
    guarded(right('orders.canCreate'), { audit: 'order.create' }),
    async (request, reply) => {
      const entry = entryOf(request);
      const body = parse(firstSaveOrderRequestSchema, request.body);
      const { storage } = request;
      const { id } = body;
      const day = madeOn(id) as string;
      /** The order of this id the day's list holds, answered as an add pressed again: nothing is
       * written or entered; the order is the answer where it holds what was sent, else a 409 carries it. */
      const again = async (found: Doc<Order>, copy: CopyMoved) => {
        const standing = pressedAgain(request, found, orderAddedAs(body, found.record));
        return reply.status(201).send({ ...standing, copy, request: null });
      };
      // Before the date is judged and before the customer and the products are priced: a press after
      // midnight, or one after a customer was deleted, finds its order on the day its id says.
      const { answer: standing, copy: standingCopy } = await change(
        request,
        listOf('orders', id),
        (list) => ({ answer: list.records.find(({ record }) => record.id === id) }),
      );
      if (standing) return again(standing, standingCopy);
      mustBeToday(id, dateNow());
      const { customer, lines, total } = await priced(storage, body);
      const drawn = (await nextNumber(storage, 'orders', { id, day })).number;
      const order: Order = {
        id,
        number: numberText(ORDER_PREFIX, drawn),
        day,
        state: 'draft',
        customer,
        lines,
        total,
        request: null,
        madeAt: now(),
        extra: body.extra,
      };
      const { put, answer, copy } = await change(request, listOf('orders', id), (list) => {
        const found = list.records.find(({ record }) => record.id === id);
        return found ? { answer: found } : { put: [order], answer: null };
      });
      // Pressed at the same moment as another: the one that wrote first is the order.
      if (answer) return again(answer, copy);
      entry.target(order.id);
      entry.saved(null, put[0].record);
      return reply.status(201).send({ ...put[0], copy, request: null });
    },
  );

  app.put(
    orderRoutes.one(':id'),
    guarded(right('orders.canEdit'), { audit: 'order.save', target: ':id' }),
    async (request) => {
      const entry = entryOf(request);
      const body = parse(resaveOrderRequestSchema, request.body);
      const id = filedIdOf(request, 'orders');
      const held = await findFiled(request.storage, 'orders', id);
      mustBeDraft(held);
      const { customer, lines, total } = await priced(request.storage, body, held.record.lines);
      const saved = await change(request, listOf('orders', id), (list) => {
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
   * there, not left and allowed to deliver, and the day not before the order's, nor too far from the day the
   * request is made (`sendableOn`, 400). The request's id is the page's own, made at the press: one pressed
   * again after its answer was lost finds its order sent with that id to that driver for that day, and both
   * are answered as they stand; that is looked for before the id's date is judged (`mustBeToday`), so a press
   * after midnight still finds its request, on the day it was first pressed. */
  async function issue(request: FastifyRequest, confirming: boolean) {
    const entry = entryOf(request);
    const body = parse(sendOrderRequestSchema, request.body);
    const { storage } = request;
    const id = filedIdOf(request, 'orders');
    const day = madeOn(id) as string;
    const held = await findFiled(storage, 'orders', id);
    const order = held.record;
    const { request: sent } = await shown(storage, order);
    if (
      held.v !== body.version &&
      sent?.id === body.id &&
      sent.driver.id === body.driverId &&
      sent.day === body.day
    ) {
      const standing = await change(request, listOf('orders', id), (list) => ({
        answer: mustFind(list, id),
      }));
      const { answer, copy } = await change(request, listOf('deliveries', body.id), (list) => ({
        answer: mustFind(list, sent.id),
      }));
      return { ...entered(request, entry, standing), request: { ...answer, copy } };
    }
    mustBeToday(body.id, dateNow());
    const allowed = confirming
      ? order.state === 'draft'
      : order.state === 'confirmed' && sent === null;
    if (held.v !== body.version || !allowed) throw conflict(held);
    // A draft is confirmed only with the customer and the products it names still in the lists: an
    // order already confirmed keeps what it was made with, and a send again needs none of them.
    if (confirming) await mustStillHold(storage, order);
    const driver = await driverOf(storage, body.driverId);
    if (!driver || !sendableOn(day, madeOn(body.id) as string, body.day)) {
      throw new HttpError(400, 'Bad request', {
        details: 'a driver who delivers, on or after the order’s day, not too far from today',
      });
    }
    await mustBeOpen(storage, body.day, driver);
    const made: DeliveryRequest = {
      id: body.id,
      number: numberText(REQUEST_PREFIX, (await nextNumber(storage, 'requests')).number),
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
    // The order and its request are one write: both stand, or neither, and a list moved since is read
    // again with both steps asked again.
    const act = flowAct(
      await readFlow(request.storage),
      [
        { kind: 'request', of: listOf('deliveries', body.id) },
        { kind: 'order', of: listOf('orders', id), pressed: id },
      ],
      (lookup) => {
        // The id is no other delivery's, so the order is never linked to a record that is not its own.
        if (
          lookup(listOf('deliveries', body.id)).records.some(({ record }) => record.id === body.id)
        ) {
          throw conflict(held);
        }
        mustHold(lookup(listOf('orders', id)), id, body.version);
        return [
          {
            kind: 'order',
            id,
            button: confirming ? 'confirm' : 'send',
            next: confirmed,
            made: [{ kind: 'request', record: made }],
          },
        ];
      },
    );
    const [second, first] = await changeAll(request, act.parts, act.fresh);
    entry.flowed(act.flowed());
    entry.saved(order, confirmed);
    return {
      ...first.put[0],
      copy: first.copy,
      request: { ...second.put[0], copy: second.copy },
    };
  }

  app.post(
    orderRoutes.confirm(':id'),
    guarded(right('orders.canEdit'), { audit: 'order.confirm', target: ':id' }),
    (request) => issue(request, true),
  );
  app.post(
    orderRoutes.send(':id'),
    guarded(right('orders.canEdit'), { audit: 'order.send', target: ':id' }),
    (request) => issue(request, false),
  );

  app.post(
    orderRoutes.cancel(':id'),
    guarded(right('orders.canDelete'), { audit: 'order.cancel', target: ':id' }),
    async (request) => {
      const entry = entryOf(request);
      const body = parse(cancelRequestSchema, request.body);
      const id = filedIdOf(request, 'orders');
      const held = await findFiled(request.storage, 'orders', id);
      const delivered = new Error('the order’s request was delivered since the order was read');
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
      // The request is cancelled with the order, in one write: one delivered stands, and so does its order.
      const link = held.record.request;
      const act = flowAct(
        await readFlow(request.storage),
        [
          ...(link ? [{ kind: 'request' as const, of: listOf('deliveries', link.id) }] : []),
          { kind: 'order', of: listOf('orders', id), pressed: id },
        ],
        (lookup) => {
          const step = cancelling(lookup(listOf('orders', id)));
          const live = link
            ? lookup(listOf('deliveries', link.id)).records.find(
                ({ record }) => record.id === link.id,
              )?.record
            : undefined;
          // Delivered between the two reads: the order read is no longer the order, so it is read again.
          if (live?.state === 'delivered') throw delivered;
          return step.put ? [{ kind: 'order', id, button: 'cancel', next: step.put[0] }] : [];
        },
      );
      const done = await changeAll(request, act.parts, act.fresh).catch(async (error: unknown) => {
        if (error !== delivered) throw error;
        throw conflict(await findFiled(request.storage, 'orders', id));
      });
      entry.flowed(act.flowed());
      const [withdrawn, saved] = link ? done : [null, done[0]];
      return {
        ...entered(request, entry, saved),
        request: withdrawn && movedOf(withdrawn),
      };
    },
  );

  /** An order moved to another of the company's statuses inside its stage (`orders.canEdit`), over the version
   * read: the engine says whether the company's map allows it, and what the move sets off (a rule of the
   * company's on the delivery) is written with it. A move pressed again after its answer was lost, the order
   * already standing there, is answered as it stands. */
  app.post(
    orderRoutes.status(':id'),
    guarded(right('orders.canEdit'), { audit: 'order.status', target: ':id' }),
    async (request) => {
      const entry = entryOf(request);
      const body = parse(moveStatusRequestSchema, request.body);
      const id = filedIdOf(request, 'orders');
      const held = await findFiled(request.storage, 'orders', id);
      const flow = await readFlow(request.storage);
      const link = held.record.request;
      const act = flowAct(
        flow,
        [
          ...(link ? [{ kind: 'request' as const, of: listOf('deliveries', link.id) }] : []),
          { kind: 'order', of: listOf('orders', id), pressed: id },
        ],
        (lookup) => {
          const found = mustFind(lookup(listOf('orders', id)), id);
          if (found.v !== body.version) {
            if (statusOf(FLOW_KINDS, flow, 'order', found.record) === body.status) return [];
            throw conflict(found);
          }
          return [{ kind: 'order', id, move: body.status }];
        },
      );
      const done = await changeAll(request, act.parts, act.fresh);
      entry.flowed(act.flowed());
      const [withdrawn, saved] = link ? done : [null, done[0]];
      return {
        ...entered(request, entry, saved),
        request: withdrawn && movedOf(withdrawn),
      };
    },
  );
}
