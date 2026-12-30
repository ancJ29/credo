import {
  asShown,
  cancelRequestSchema,
  confirmedAlone,
  confirmAloneRequestSchema,
  DAY_CLOSED,
  FLOW_KINDS,
  givenAt,
  dayCopy,
  type CopyMoved,
  type FlowConfig,
  type DeliveryRequest,
  type Driver,
  madeOn,
  customerIdOf,
  isWalkIn,
  orderAddedAs,
  PICKS_REFUSED,
  type OrderLine,
  walkInCopyOf,
  type Order,
  orderRoutes,
  requestOrderOf,
  noteFieldsOf,
  GONE_CUSTOMER,
  goneProduct,
  priceLines,
  totalOf,
  unpricedProduct,
  ROUTES,
  notedAs,
  datedAs,
  orderableOn,
  orderDayOf,
  plannableOn,
  DELIVER_DATE_REFUSED,
  ORDER_DATE_REFUSED,
  dayCode,
  nextDayNumber,
  firstSaveOrderRequestSchema,
  PARTS_MAX,
  partOf,
  partOfLink,
  statusOf,
  withoutRest,
  resaveOrderRequestSchema,
  saveOrderRequestSchema,
  sendableOn,
  sendOrderRequestSchema,
  withPlace,
  vietnamDay,
  byHandOf,
  freeOf,
  withToCollect,
  pricesOn,
  messagedAs,
  NO_LINES_REFUSED,
  ordersByMessage,
} from '@credo/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { z } from 'zod';
import { entered, pressedAgain } from '../audit';
import { conflict, HttpError, parse } from '../errors';
import { entryOf, guarded, right, step, whoOf } from '../guard';
import { type Asked, mustBegin, mustPress } from '../records/asked';
import { closedDayOf } from '../records/closed-days';
import { findRequest, notesOf } from '../records/deliveries';
import { readDocumentSetup } from '../records/document-setup';
import { driverOf } from '../records/drivers';
import { readListSetup } from '../records/list-setup';
import { readSettingOn } from '../records/config';
import { readSettings } from '../records/settings';
import { readFlowAndPresses } from '../records/flow';
import { flowAct, stampOf } from '../records/flow-act';
import { CUSTOMER_LIST, PRODUCT_LIST } from '../records/lists';
import { findFiled, listOf, mustBeToday } from '../records/filed';
import { mustHaveArrived } from '../records/order-photos';
import { ordersOf } from '../records/orders';
import type { TenantStorage } from '../records/records';
import {
  change,
  changeAll,
  type Doc,
  mustFind,
  mustHold,
  readWhole,
  saveOver,
  type Step,
  type Whole,
} from '../records/whole';
import { registerListCopy } from './copies';
import { pressOrder } from './press-order';
import { dayOf, filedIdOf, type Deps } from './request';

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
  held: readonly OrderLine[] = [],
) {
  // A walk-in buyer is no record: the copy is made from the save alone, and no customer is read.
  // The products' fields are read for a save that sends cells alone.
  const picked = body.lines.some((line) => line.cells !== undefined);
  const [customer, products, pricesRequired, fields] = await Promise.all([
    body.walkIn
      ? walkInCopyOf(body.walkIn)
      : // Both callers parse with a schema that names a customer or a walk-in buyer, one of the two.
        customerOf(storage, body.customerId as string),
    productsOf(storage),
    readSettingOn(storage, pricesOn),
    picked ? readListSetup(storage, 'products').then(({ setup }) => setup.customFields) : [],
  ]);
  const lines = priceLines(body.lines, products, pricesRequired, fields, held);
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
  // With prices required, a product with no price is named as a gone one is.
  if (lines.kind === 'unpriced') {
    throw new HttpError(400, 'Bad request', {
      details: unpricedProduct(
        lines.productId,
        held.find((line) => line.productId === lines.productId)?.code,
      ),
    });
  }
  if (lines.kind === 'picks') {
    throw new HttpError(400, 'Bad request', { details: PICKS_REFUSED });
  }
  if (lines.kind !== 'priced') {
    throw new HttpError(400, 'Bad request', { details: 'a customer and products of the lists' });
  }
  // The customer's other addresses stay in their book, the usual one's id with them: they do not travel in every order and
  // delivery.
  if (isWalkIn(customer)) return { customer, lines: lines.lines, total: lines.total };
  const { addresses: _book, usualPlace: _usual, ...extra } = customer.extra;
  return { customer: { ...customer, extra }, lines: lines.lines, total: lines.total };
}

/** A save that asks for an order with no products, or sends the customer's message, is a 400 while the company has not
 * turned that on: but what the order `held` already holds is saved again or less of it, and a message may always be
 * taken off. No settings are read for a save that asks neither. */
export async function mustTakeMessage(
  storage: TenantStorage,
  body: Pick<z.infer<typeof saveOrderRequestSchema>, 'noLines' | 'message'>,
  held?: Order,
) {
  const asksNone = body.noLines === true && !(held && held.lines.length === 0);
  const asksWords =
    !!body.message &&
    ((body.message.text !== undefined && body.message.text !== held?.message?.text) ||
      (body.message.photos ?? []).some((id) => !held?.message?.photos?.includes(id)));
  if (!asksNone && !asksWords) return;
  // Off unless ticked, so no record of settings is off too.
  const config = (await readSettings(storage))?.part('config')?.record;
  if (!config || !ordersByMessage(config)) {
    throw new HttpError(400, 'Bad request', { details: NO_LINES_REFUSED });
  }
}

/** A draft's customer and each product of its lines are still in the lists, else a 400 that names the first one gone. */
async function mustStillHold(storage: TenantStorage, order: Order) {
  const customerId = customerIdOf(order.customer);
  if (customerId !== null && !(await customerOf(storage, customerId))) {
    throw new HttpError(400, 'Bad request', { details: GONE_CUSTOMER });
  }
  const held = new Set((await productsOf(storage)).map((product) => product.id));
  const gone = order.lines.find((line) => !held.has(line.productId));
  if (gone) {
    throw new HttpError(400, 'Bad request', { details: goneProduct(gone.productId, gone.code) });
  }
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

/** An order's own date, where one is sent, is from `ORDER_BEHIND_DAYS` before the day it was
 * typed in to `ORDER_AHEAD_DAYS` after it (400). */
function mustBeOrderable(madeDay: string, orderedOn: string | undefined) {
  if (orderedOn !== undefined && !orderableOn(madeDay, orderedOn)) {
    throw new HttpError(400, 'Bad request', {
      details: ORDER_DATE_REFUSED,
    });
  }
}

/** The planned delivery day, where one is held, is from the order's own date to `SEND_AHEAD_DAYS` after the day it
 * is typed in (400). `orderDay` and `deliverOn` are the ones the save leaves the order with. */
function mustBePlannable(madeDay: string, orderDay: string, deliverOn: string | undefined) {
  if (deliverOn !== undefined && deliverOn !== '' && !plannableOn(madeDay, orderDay, deliverOn)) {
    throw new HttpError(400, 'Bad request', { details: DELIVER_DATE_REFUSED });
  }
}

/** The office's orders: a day's copy, the same for everybody of the company, and an order added, saved,
 * confirmed, sent or cancelled. An order is one record of its day's list (`records/orders.ts`), its
 * request one of its own day's (`records/deliveries.ts`). Each act that touches both is one write of both
 * lists or none (`changeAll`), so no stop leaves one without the other. Each act answers both, each as
 * its list now holds it. */
export function registerOrderRoutes(
  app: FastifyInstance,
  { now, dateNow }: Pick<Deps, 'now'> & { dateNow: () => number },
) {
  registerListCopy(app, dayCopy('orders', ':day'), (request) => ordersOf(dayOf(request)), {
    priced: true,
  });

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
      mustBeOrderable(day, body.orderedOn);
      mustBePlannable(day, body.orderedOn ?? day, body.deliverOn);
      await mustTakeMessage(storage, body);
      const madeBy = body.message?.photos ? whoOf(request).employeeId : null;
      const { customer, lines, total } = await priced(storage, body);
      // The order it is copied from is one of this company's, else a bad link; its number is kept beside its id as a memo.
      const original = body.copiedFrom
        ? (await readWhole(storage, listOf('orders', body.copiedFrom))).records.find(
            ({ record }) => record.id === body.copiedFrom,
          )?.record
        : undefined;
      if (body.copiedFrom && !original) {
        throw new HttpError(400, 'Bad request', { details: 'an order of the company to copy' });
      }
      // How the code is made, read once before the write: a save of it during this add applies to the next.
      const numbering = (await readDocumentSetup(storage, 'orders')).setup.numbering;
      const { put, answer, copy } = await change(request, listOf('orders', id), (list) => {
        const found = list.records.find(({ record }) => record.id === id);
        if (found) return { answer: found };
        // The number is drawn in the day's own list, in the write of the order: a list moved by another
        // add is read again and the number drawn again.
        const count = nextDayNumber(list, 'orders', day);
        const order: Order = datedAs(
          {
            id,
            number: dayCode(numbering, day, count),
            day,
            state: 'draft',
            customer,
            lines,
            total,
            request: null,
            madeAt: now(),
            extra: body.extra,
            ...(body.note ? { note: body.note } : {}),
            ...(body.message ? { message: body.message } : {}),
            ...(madeBy ? { madeBy } : {}),
            ...(body.urgent ? { urgent: true as const } : {}),
            ...(original ? { copiedFrom: { id: original.id, number: original.number } } : {}),
          },
          body,
        );
        return { put: [order], numbering: { ...list.numbering, orders: count }, answer: null };
      });
      // Pressed at the same moment as another: the one that wrote first is the order.
      if (answer) return again(answer, copy);
      entry.target(id);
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
      mustBeOrderable(held.record.day, body.orderedOn);
      // The plan is judged against the date the save leaves: the one it sends, else the stored one, and the plan it
      // sends, else the stored one (a new date after a kept plan is refused).
      mustBePlannable(
        held.record.day,
        body.orderedOn ?? orderDayOf(held.record),
        body.deliverOn ?? held.record.deliverOn,
      );
      await mustTakeMessage(request.storage, body, held.record);
      const { customer, lines, total } = await priced(request.storage, body, held.record.lines);
      const saved = await change(request, listOf('orders', id), (list) => {
        mustBeDraft(mustFind(list, id));
        return saveOver(list, id, body.version, (found) =>
          datedAs(
            messagedAs(
              notedAs({ ...found, customer, lines, total, extra: body.extra }, body.note),
              body.message,
            ),
            body,
          ),
        );
      });
      return { ...entered(request, entry, saved), request: null };
    },
  );

  /** A draft confirmed with no driver and no day: the order stands confirmed with no request, its goods as the
   * company's table says, and the day it was confirmed on. A press again after its answer was lost, the order
   * already standing so, is answered as it stands. */
  async function confirmAlone(
    request: FastifyRequest,
    version: string,
    passing: (at: Order | undefined) => Asked,
    flow: FlowConfig,
  ) {
    const { storage } = request;
    const id = filedIdOf(request, 'orders');
    const held = await findFiled(storage, 'orders', id);
    const order = held.record;
    if (held.v === version || !confirmedAlone(order)) {
      if (held.v !== version || order.state !== 'draft') throw conflict(held);
      await mustStillHold(storage, order);
      await mustHaveArrived(storage, order);
    }
    const asked = passing(held.v === version ? order : undefined);
    return pressOrder(
      request,
      order,
      (lookup) => {
        const orders = lookup(listOf('orders', id));
        const found = mustFind(orders, id);
        // two presses at the same moment: the one that wrote second finds the order standing as it asked
        if (found.v !== version && confirmedAlone(found.record)) return [];
        mustHold(orders, id, version);
        const confirmed: Order = {
          ...found.record,
          state: 'confirmed',
          request: null,
          confirmedOn: vietnamDay(dateNow()),
        };
        return [{ kind: 'order', id, button: 'confirm', next: confirmed }];
      },
      { now, dateNow },
      asked,
      flow,
    );
  }

  /** A draft confirmed, over the version read. */
  async function confirm(request: FastifyRequest) {
    const { version } = parse(confirmAloneRequestSchema, request.body);
    const rules = await readFlowAndPresses(request.storage);
    const passing = mustBegin(whoOf(request), rules, { press: 'confirm' });
    return confirmAlone(request, version, passing, rules.flow);
  }

  /** The request a send makes, written with the order that names it. The driver must be
   * there, not left and allowed to deliver, and the day not before the order's, nor too far from the day the
   * request is made (`sendableOn`, 400). The request's id is the page's own, made at the press: one pressed
   * again after its answer was lost finds its order sent with that id to that driver for that day, and both
   * are answered as they stand; that is looked for before the id's date is judged (`mustBeToday`), so a press
   * after midnight still finds its request, on the day it was first pressed. */
  async function issue(request: FastifyRequest) {
    const entry = entryOf(request);
    const body = parse(sendOrderRequestSchema, request.body);
    const { storage } = request;
    const rules = await readFlowAndPresses(storage);
    const passing = mustBegin(whoOf(request), rules, { press: 'send' });
    const id = filedIdOf(request, 'orders');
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
    const allowed = order.state === 'confirmed' && sent === null && order.outside === undefined;
    if (held.v !== body.version || !allowed) throw conflict(held);
    const driver = await driverOf(storage, body.driverId);
    if (!driver || !sendableOn(orderDayOf(order), madeOn(body.id) as string, body.day)) {
      throw new HttpError(400, 'Bad request', {
        details: 'a driver who delivers, on or after the order’s day, not too far from today',
      });
    }
    await mustBeOpen(storage, body.day, driver);
    const asked = passing(order);
    const { flow } = rules;
    const givenStatus = givenAt(flow);
    // How the request's code is made, read once with the flow: a save of it during this press applies to the next.
    const numbering = (await readDocumentSetup(storage, 'deliveries')).setup.numbering;
    // The values the note carries of the order's own fields; the fields are read only where the order holds a value.
    const noted =
      Object.keys(order.extra).length === 0
        ? undefined
        : noteFieldsOf(order.extra, (await readListSetup(storage, 'orders')).setup.customFields);
    // The part this delivery carries: the whole rest, or the lines asked, each within its line's rest.
    const given = partOf(order, body.lines);
    if (!given || (order.delivered?.length ?? 0) >= PARTS_MAX) {
      throw new HttpError(400, 'Bad request', { details: 'a part within what is left to deliver' });
    }
    // the status the order stands at as it is given, which a part delivered brings it back to
    const from = statusOf(FLOW_KINDS, flow, 'order', order);
    // What was taken by hand and no earlier part holds lowers what this one has to collect; read after the order,
    // which the write holds at this version, and only where something was taken by hand.
    const free =
      byHandOf(order) > 0
        ? await notesOf(storage, order).then(({ notes, closed }) => freeOf(order, notes, closed))
        : 0;
    // a give keeps goods that were asked back as they stand: they count again only once the warehouse receives them
    const { dropped: _dropped, ...rest } = order;
    // The order and its request are one write: both stand, or neither, and a list moved since is read
    // again with both steps asked again.
    const act = flowAct(
      flow,
      [
        { kind: 'request', of: listOf('deliveries', body.id), counts: 'deliveries' },
        { kind: 'order', of: listOf('orders', id), pressed: id },
      ],
      (lookup) => {
        const orders = lookup(listOf('orders', id));
        mustHold(orders, id, body.version);
        // The id is no other delivery's, so the order is never linked to a record that is not its own.
        const deliveries = lookup(listOf('deliveries', body.id));
        if (deliveries.records.some(({ record }) => record.id === body.id)) {
          throw conflict(mustFind(orders, id));
        }
        // The request's number is drawn here, from the list as this try read it: a list moved by another
        // send is read again and the number drawn again.
        const whole: DeliveryRequest = {
          id: body.id,
          number: dayCode(
            numbering,
            madeOn(body.id) as string,
            nextDayNumber(deliveries, 'deliveries', madeOn(body.id) as string),
          ),
          day: body.day,
          state: 'waiting',
          driver,
          order: requestOrderOf(order, noted),
          customer: withPlace(order.customer, body.place),
          lines: given,
          // An order holds a total only where every line is priced, and so does each part of it.
          ...(order.total === undefined ? {} : { total: totalOf(given)! }),
          madeAt: now(),
          ...(order.note === undefined ? {} : { note: order.note }),
          // with lines the driver has the goods already: the customer's words go no further than they must
          ...(given.length > 0 || !order.message ? {} : { message: order.message }),
          ...(body.driverNote === undefined ? {} : { driverNote: body.driverNote }),
          extra: body.extra ?? {},
        };
        const made = withToCollect(whole, (whole.total ?? 0) - free);
        const link = {
          id: made.id,
          number: made.number,
          day: made.day,
          driver,
          ...(from === 'confirmed' ? {} : { from }),
          ...partOfLink(order, given),
          ...(givenStatus === undefined ? {} : { landed: true as const }),
        };
        const confirmed: Order = {
          ...rest,
          state: 'confirmed',
          request: link,
        };
        return [
          {
            kind: 'order',
            id,
            button: 'send',
            next: confirmed,
            made: [{ kind: 'request', record: made }],
            ...(givenStatus === undefined ? {} : { status: givenStatus }),
          },
        ];
      },
      stampOf(whoOf(request), now(), dateNow()),
      asked,
    );
    const [second, first] = await changeAll(request, act.parts, act.fresh);
    entry.flowed(act.flowed());
    entry.saved(order, first.put[0].record);
    return {
      ...first.put[0],
      copy: first.copy,
      request: { ...second.put[0], copy: second.copy },
    };
  }

  app.post(
    orderRoutes.confirm(':id'),
    guarded(step('orders.canEdit', 'orders.canView'), { audit: 'order.confirm', target: ':id' }),
    (request) => confirm(request),
  );
  app.post(
    orderRoutes.send(':id'),
    guarded(step('orders.canEdit', 'orders.canView'), { audit: 'order.send', target: ':id' }),
    (request) => issue(request),
  );

  app.post(
    orderRoutes.cancel(':id'),
    guarded(step('orders.canDelete', 'orders.canView'), { audit: 'order.cancel', target: ':id' }),
    async (request) => {
      const body = parse(cancelRequestSchema, request.body);
      const rules = await readFlowAndPresses(request.storage);
      const asked = mustPress(whoOf(request), rules, { press: 'cancel' });
      const id = filedIdOf(request, 'orders');
      const held = await findFiled(request.storage, 'orders', id);
      /** A draft or a confirmed order cancelled over the version read. */
      const cancelling = (list: Whole<Order>): Step<Order, Doc<Order>> => {
        const found = mustFind(list, id);
        if (found.v === body.version && !['draft', 'confirmed'].includes(found.record.state)) {
          throw conflict(found);
        }
        // An order with a part delivered keeps it: its rest is what is cancelled, once no delivery of it is live
        // and none of its goods are still on their way back to the warehouse.
        if (
          found.v === body.version &&
          found.record.delivered?.length &&
          (found.record.request || found.record.returning)
        ) {
          throw conflict(found);
        }
        return saveOver(list, id, body.version, (order) =>
          order.delivered?.length
            ? withoutRest(order, body.reason)
            : {
                ...order,
                state: 'cancelled',
                request: null,
                ...(body.reason === undefined ? {} : { cancelReason: body.reason }),
              },
        );
      };
      // Judged on the order alone before its request is touched.
      cancelling({ records: [held] });
      // The request is cancelled with the order, in one write: one delivered stands, and so does its order.
      return pressOrder(
        request,
        held.record,
        (lookup) => {
          const step = cancelling(lookup(listOf('orders', id)));
          // the rest cancelled finishes the order (`fulfil`); any other cancel is the order's
          return step.put
            ? [
                {
                  kind: 'order',
                  id,
                  button: step.put[0].state === 'fulfilled' ? 'fulfil' : 'cancel',
                  next: step.put[0],
                },
              ]
            : [];
        },
        { now, dateNow },
        asked,
        rules.flow,
      );
    },
  );
}
