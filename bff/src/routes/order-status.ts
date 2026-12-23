import {
  asShown,
  correctable,
  correctedLines,
  correctOrderRequestSchema,
  type DeliveryRequest,
  FLOW_KINDS,
  goneProduct,
  unpricedProduct,
  moveStatusRequestSchema,
  notedAs,
  type Order,
  orderOpen,
  newFiledId,
  orderRoutes,
  receivedBackRequestSchema,
  seenRequestSchema,
  returnProblem,
  mayReopen,
  mayGoOutside,
  awaitsOutside,
  outsideSentAt,
  officeDelivers,
  officeDeliveredRequestSchema,
  awaitsOffice,
  DAY_CLOSED,
  outsideOrderRequestSchema,
  outsideDoneRequestSchema,
  reopenOrderRequestSchema,
  sameValue,
  returnRequestSchema,
  serverDay,
  statusOf,
  stockAfter,
  stockKept,
  type StockChange,
  type StockItem,
  thousandthsOf,
  urgentOrderRequestSchema,
  withReturn,
  freeOf,
  withToCollect,
} from '@credo/shared';
import type { FastifyInstance } from 'fastify';
import { entered } from '../audit';
import { conflict, forbidden, HttpError, parse } from '../errors';
import { entryOf, guarded, right, whoOf } from '../guard';
import { newId } from '../ids';
import { closedDayOf } from '../records/closed-days';
import { readPricesRequired, readStockOn } from '../records/config';
import { actorOf } from '../records/actor';
import { findFiled, listOf } from '../records/filed';
import { readFlow } from '../records/flow';
import { flowAct, stampOf } from '../records/flow-act';
import { PRODUCT_LIST } from '../records/lists';
import { STOCK_LIST, stockMovesOf } from '../records/stock';
import {
  change,
  changeAll,
  movedOf,
  mustFind,
  part,
  readWhole,
  saveOver,
  type Step,
} from '../records/whole';
import { filedIdOf, type Deps } from './request';

/** The order's move to another status, one route, beside the order routes it leaves (`orders.ts`). */
export function registerOrderStatusRoutes(
  app: FastifyInstance,
  { now, dateNow }: Pick<Deps, 'now'> & { dateNow: () => number },
) {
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
        stampOf(whoOf(request), now(), dateNow()),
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

  /** A confirmed order taken back to draft (`orders.canEdit`), over the version read, while nothing of it has left
   * (`mayReopen`): its waiting delivery is cancelled with it and its goods are freed by the engine. A press again
   * after its answer was lost, the order already a draft, is answered as it stands; a moved version or an order that
   * may not go back is a 409. */
  app.post(
    orderRoutes.reopen(':id'),
    guarded(right('orders.canEdit'), { audit: 'order.reopen', target: ':id' }),
    async (request) => {
      const entry = entryOf(request);
      const body = parse(reopenOrderRequestSchema, request.body);
      const id = filedIdOf(request, 'orders');
      const held = await findFiled(request.storage, 'orders', id);
      const link = held.record.request;
      const act = flowAct(
        await readFlow(request.storage),
        [
          ...(link ? [{ kind: 'request' as const, of: listOf('deliveries', link.id) }] : []),
          { kind: 'order', of: listOf('orders', id), pressed: id },
        ],
        (lookup) => {
          const found = mustFind(lookup(listOf('orders', id)), id);
          if (found.v !== body.version) {
            if (found.record.state === 'draft') return [];
            throw conflict(found);
          }
          if (!mayReopen(found.record)) throw conflict(found);
          const {
            status: _status,
            confirmedOn: _on,
            dropped: _dropped,
            corrected: _corrected,
            outside: _outside,
            ...rest
          } = found.record;
          return [
            {
              kind: 'order',
              id,
              button: 'reopen',
              next: { ...rest, state: 'draft', request: null },
            },
          ];
        },
        stampOf(whoOf(request), now(), dateNow()),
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

  /** The goods of an order that came back (its delivery or the order was cancelled while they were out) received
   * in the warehouse, by whoever may count stock, over the version read: one engine press that changes the order
   * in place, so the goods settle at the order's status and the change is filed. An order that asks for nothing
   * back is a 409 as it is now, unless the version moved and it is already as this act leaves it (pressed again). */
  app.post(
    orderRoutes.receivedBack(':id'),
    guarded(right('products.canEdit'), { audit: 'order.received-back', target: ':id' }),
    async (request) => {
      const entry = entryOf(request);
      const body = parse(receivedBackRequestSchema, request.body);
      const id = filedIdOf(request, 'orders');
      const held = await findFiled(request.storage, 'orders', id);
      const link = held.record.request;
      const act = flowAct(
        await readFlow(request.storage),
        [
          ...(link ? [{ kind: 'request' as const, of: listOf('deliveries', link.id) }] : []),
          { kind: 'order', of: listOf('orders', id), pressed: id },
        ],
        (lookup) => {
          const found = mustFind(lookup(listOf('orders', id)), id);
          if (found.record.returning !== true) {
            if (found.v !== body.version) return [];
            throw conflict(found);
          }
          if (found.v !== body.version) throw conflict(found);
          const { returning: _back, ...next } = found.record;
          return [{ kind: 'order', id, touch: next }];
        },
        stampOf(whoOf(request), now(), dateNow()),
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

  /** A confirmed order's lines and note put right over the version read (`orders.canEdit`), before its goods are set
   * aside: the order and its live delivery are one write (the delivery carries the same lines, total and note), and
   * the one who acts next is told, by the mark `corrected` on the delivery or, with none live, on the order. A line
   * kept keeps its price; a line added takes today's. An order that may no longer be put right (`correctable`) is a
   * 409 as it is now. */
  app.put(
    orderRoutes.correct(':id'),
    guarded(right('orders.canEdit'), { audit: 'order.correct', target: ':id' }),
    async (request) => {
      const entry = entryOf(request);
      const body = parse(correctOrderRequestSchema, request.body);
      const id = filedIdOf(request, 'orders');
      const { storage } = request;
      const held = await findFiled(storage, 'orders', id);
      const link = held.record.request;
      const products = (await readWhole(storage, PRODUCT_LIST)).records.map(({ record }) => record);
      const pricesRequired = await readPricesRequired(storage);
      const who = whoOf(request);
      const act = flowAct(
        await readFlow(storage),
        [
          ...(link ? [{ kind: 'request' as const, of: listOf('deliveries', link.id) }] : []),
          { kind: 'order', of: listOf('orders', id), pressed: id },
        ],
        (lookup) => {
          const found = mustFind(lookup(listOf('orders', id)), id);
          const live = link
            ? lookup(listOf('deliveries', link.id)).records.find(
                ({ record }) => record.id === link.id,
              )?.record
            : undefined;
          if (found.v !== body.version || !correctable(found.record, live)) throw conflict(found);
          const priced = correctedLines(found.record.lines, body.lines, products, pricesRequired);
          if (priced.kind !== 'priced') {
            throw new HttpError(400, 'Bad request', {
              details:
                priced.kind === 'unknown'
                  ? goneProduct(priced.productId)
                  : priced.kind === 'unpriced'
                    ? unpricedProduct(priced.productId)
                    : 'a total the app can hold',
            });
          }
          const corrected = { at: now(), by: who.name };
          const { lines, total } = priced;
          const { corrected: _read, ...rest } = found.record;
          const next: Order = notedAs(
            { ...rest, lines, total, ...(live ? {} : { corrected }) },
            body.note,
          );
          return [
            { kind: 'order', id, touch: next },
            ...(live
              ? [
                  {
                    kind: 'request' as const,
                    id: live.id,
                    // what is left to collect is worked out again from the new total: it has no earlier part
                    touch: notedAs(
                      withToCollect(
                        { ...live, lines, total, corrected },
                        // with no total nothing is kept, whatever the figure
                        total! - freeOf(found.record, [], new Set()),
                      ),
                      next.note ?? '',
                    ),
                  },
                ]
              : []),
          ];
        },
        stampOf(who, now(), dateNow()),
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

  /** An order marked urgent, or not (`orders.canEdit`), over the version read, on any order not yet finished as it is shown
   * (a draft too). The order and the delivery it waits on are one write: the delivery's copy of the order holds the
   * flag as well; a delivered or cancelled one keeps its copy. No status moves and no stock changes. A version moved
   * where the order already stands as asked is answered as it stands; an order finished is a 409. */
  app.post(
    orderRoutes.urgent(':id'),
    guarded(right('orders.canEdit'), { audit: 'order.urgent', target: ':id' }),
    async (request) => {
      const entry = entryOf(request);
      const body = parse(urgentOrderRequestSchema, request.body);
      const id = filedIdOf(request, 'orders');
      const held = await findFiled(request.storage, 'orders', id);
      const link = held.record.request;
      const flagged = <R extends { urgent?: true }>(record: R): R => {
        const { urgent: _was, ...rest } = record;
        return (body.urgent ? { ...rest, urgent: true } : rest) as R;
      };
      const orderPart = part(listOf('orders', id), (list, lookup) => {
        const found = mustFind(list, id);
        const live = link
          ? lookup(listOf('deliveries', link.id)).records.find(
              ({ record }) => record.id === link.id,
            )?.record
          : undefined;
        if (!orderOpen(asShown(found.record, live))) throw conflict(found);
        return saveOver(list, id, body.version, flagged);
      });
      const done = link
        ? await changeAll(request, [
            orderPart,
            part(listOf('deliveries', link.id), (list): Step<DeliveryRequest, undefined> => {
              const found = list.records.find(({ record }) => record.id === link.id);
              if (!found || found.record.state !== 'waiting') return { answer: undefined };
              const order = flagged(found.record.order);
              if (order.urgent === found.record.order.urgent) return { answer: undefined };
              return { put: [{ ...found.record, order }], answer: undefined };
            }),
          ] as const)
        : await changeAll(request, [orderPart] as const);
      const [saved, moved] = done as [(typeof done)[0], (typeof done)[1] | undefined];
      return { ...entered(request, entry, saved), request: moved ? movedOf(moved) : null };
    },
  );

  /** An order handed over with no company delivery ("Giao ngoài", `orders.canEdit`), over the version read, while it is
   * confirmed with no live delivery (`mayGoOutside`): at the counter it is fulfilled at once (one engine press `fulfil`);
   * with a carrier it is sent (the press `send`) and lands on "Đã gửi" where the company's flow holds it, else keeps its
   * step. No delivery is made. A version moved where the order already stands as asked is answered as it stands; any other
   * moved version, or an order not offered it, is a 409. */
  app.post(
    orderRoutes.outside(':id'),
    guarded(right('orders.canEdit'), { audit: 'order.outside', target: ':id' }),
    async (request) => {
      const entry = entryOf(request);
      const body = parse(outsideOrderRequestSchema, request.body);
      const id = filedIdOf(request, 'orders');
      await findFiled(request.storage, 'orders', id);
      const flow = await readFlow(request.storage);
      // no delivery list is read: an order with a delivery is a 409 before the engine looks at its link
      const act = flowAct(
        flow,
        [{ kind: 'order', of: listOf('orders', id), pressed: id }],
        (lookup) => {
          const found = mustFind(lookup(listOf('orders', id)), id);
          if (found.v !== body.version) {
            if (sameValue(found.record.outside, body.outside)) return [];
            throw conflict(found);
          }
          if (!mayGoOutside(found.record)) throw conflict(found);
          const { dropped: _dropped, ...rest } = found.record;
          const next: Order = { ...rest, outside: body.outside };
          const sentAt = outsideSentAt(flow);
          return [
            body.outside.how === 'counter'
              ? { kind: 'order', id, button: 'fulfil', next }
              : {
                  kind: 'order',
                  id,
                  button: 'send',
                  next,
                  ...(sentAt === undefined ? {} : { status: sentAt }),
                },
          ];
        },
        stampOf(whoOf(request), now(), dateNow()),
      );
      const [saved] = await changeAll(request, act.parts, act.fresh);
      entry.flowed(act.flowed());
      return { ...entered(request, entry, saved), request: null };
    },
  );

  /** An order sent with a carrier marked delivered (`orders.canEdit`), over the version read: one engine press `fulfil`,
   * with no driver and no delivery. A version moved where the order is already fulfilled so is answered as it stands;
   * any other moved version, or an order not waiting on a carrier, is a 409. */
  app.post(
    orderRoutes.outsideDone(':id'),
    guarded(right('orders.canEdit'), { audit: 'order.outside-done', target: ':id' }),
    async (request) => {
      const entry = entryOf(request);
      const body = parse(outsideDoneRequestSchema, request.body);
      const id = filedIdOf(request, 'orders');
      await findFiled(request.storage, 'orders', id);
      const act = flowAct(
        await readFlow(request.storage),
        [{ kind: 'order', of: listOf('orders', id), pressed: id }],
        (lookup) => {
          const found = mustFind(lookup(listOf('orders', id)), id);
          if (found.v !== body.version) {
            if (found.record.state === 'fulfilled' && found.record.outside?.how === 'carrier') {
              return [];
            }
            throw conflict(found);
          }
          if (!awaitsOutside(found.record)) throw conflict(found);
          return [{ kind: 'order', id, button: 'fulfil', next: found.record }];
        },
        stampOf(whoOf(request), now(), dateNow()),
      );
      const [saved] = await changeAll(request, act.parts, act.fresh);
      entry.flowed(act.flowed());
      return { ...entered(request, entry, saved), request: null };
    },
  );

  /** A waiting delivery note marked delivered in its driver's place (`orders.canEdit`), over the order's version read, where
   * the company lets the office (`officeDelivered`; else a 403 and nothing is written): one engine press `deliver` on the
   * note (delivered now, marked by this person), and the order follows by the company's rules, both in one write. A day
   * closed for its driver is refused as the driver's own press is. A note already delivered by the office, the version moved,
   * is answered as it stands; any other moved version, or an order with no waiting note, is a 409. */
  app.post(
    orderRoutes.delivered(':id'),
    guarded(right('orders.canEdit'), { audit: 'order.delivered', target: ':id' }),
    async (request) => {
      const entry = entryOf(request);
      const body = parse(officeDeliveredRequestSchema, request.body);
      const id = filedIdOf(request, 'orders');
      const { storage } = request;
      const held = await findFiled(storage, 'orders', id);
      const flow = await readFlow(storage);
      if (!officeDelivers(flow)) throw forbidden();
      const link = held.record.request;
      if (!link) throw conflict(held);
      const note = (await findFiled(storage, 'deliveries', link.id)).record;
      // a day closed for the driver is delivered by nobody; the office moves the note or cancels it
      if (note.state === 'waiting' && (await closedDayOf(storage, note.day, note.driver.id))) {
        throw new HttpError(400, 'Bad request', { details: DAY_CLOSED });
      }
      const who = whoOf(request);
      const act = flowAct(
        flow,
        [
          { kind: 'request', of: listOf('deliveries', link.id), pressed: link.id },
          { kind: 'order', of: listOf('orders', id), pressed: id },
        ],
        (lookup) => {
          const found = mustFind(lookup(listOf('orders', id)), id);
          const live = mustFind(lookup(listOf('deliveries', link.id)), link.id);
          if (found.v !== body.version) {
            if (live.record.state === 'delivered' && live.record.markedBy !== undefined) return [];
            throw conflict(found);
          }
          if (!awaitsOffice(found.record)) throw conflict(found);
          return [
            {
              kind: 'request',
              id: link.id,
              button: 'deliver',
              next: {
                ...live.record,
                state: 'delivered',
                deliveredAt: now(),
                markedBy: { id: who.employeeId ?? null, name: who.name },
              },
            },
          ];
        },
        stampOf(who, now(), dateNow()),
      );
      const [moved, saved] = await changeAll(request, act.parts, act.fresh);
      entry.flowed(act.flowed());
      return { ...entered(request, entry, saved), request: movedOf(moved) };
    },
  );

  /** The order's own "corrected" mark read and cleared by its next person (`orders.canView`), over the version read.
   * One already cleared, the version moved, is answered as it stands. */
  app.post(
    orderRoutes.seen(':id'),
    guarded(right('orders.canView'), { audit: 'order.seen', target: ':id' }),
    async (request) => {
      const entry = entryOf(request);
      const body = parse(seenRequestSchema, request.body);
      const id = filedIdOf(request, 'orders');
      const saved = await change(request, listOf('orders', id), (list) =>
        saveOver(list, id, body.version, (found) => {
          const { corrected: _read, ...rest } = found;
          return rest;
        }),
      );
      return { ...entered(request, entry, saved), request: null };
    },
  );

  /** A customer's return of a fulfilled order, by whoever may edit orders, over the version read: the order stays
   * fulfilled and keeps the return; the good part of each product whose stock is kept raises what is in the warehouse,
   * and the change that says why is filed with it, in one write. No money moves. A return that asks for more than
   * is left to come back, or for a product twice, is a 400; an order that is not fulfilled, or saved since, a 409. */
  app.post(
    orderRoutes.return(':id'),
    guarded(right('orders.canEdit'), { audit: 'order.return', target: ':id' }),
    async (request) => {
      const entry = entryOf(request);
      const body = parse(returnRequestSchema, request.body);
      const id = filedIdOf(request, 'orders');
      const { storage } = request;
      const stockOn = await readStockOn(storage);
      const kept = new Set(
        (await readWhole(storage, PRODUCT_LIST)).records
          .filter(({ record }) => stockKept(stockOn, record))
          .map(({ record }) => record.id),
      );
      const by = await actorOf(request);
      const at = now();
      const day = serverDay(dateNow());

      /** What the order part left, for the parts that write the stock and its change. */
      let saved: Order | null = null;
      let item: StockItem[] = [];
      const [order] = await changeAll(
        request,
        [
          part(listOf('orders', id), (list) => {
            saved = null;
            const found = mustFind(list, id);
            if (found.v !== body.version) throw conflict(found);
            const problem = returnProblem(found.record, body.lines);
            if (problem === 'not-fulfilled') throw conflict(found);
            if (problem) throw new HttpError(400, 'Bad request', { details: `return-${problem}` });
            saved = withReturn(found.record, { at, by, lines: body.lines });
            return { put: [saved], answer: found };
          }),
          part(STOCK_LIST, (list) => {
            item = [];
            const changes = body.lines.flatMap(({ productId, good }): StockChange[] =>
              kept.has(productId) && good > 0
                ? [
                    {
                      product: productId,
                      hand: thousandthsOf(good),
                      held: 0,
                      order: { id, number: saved!.number },
                    },
                  ]
                : [],
            );
            if (changes.length === 0) return { answer: undefined };
            const after = stockAfter(
              list.records.map(({ record }) => record),
              changes,
            );
            item = after.items;
            return { put: after.stock, answer: undefined };
          }),
          part(stockMovesOf(day), () => ({
            put:
              item.length > 0
                ? [
                    {
                      id: newFiledId('stockMoves', day, newId()),
                      cause: { kind: 'return' as const, id, number: saved!.number },
                      by,
                      at,
                      from: null,
                      to: null,
                      items: item,
                    },
                  ]
                : [],
            answer: undefined,
          })),
        ],
        () => {
          saved = null;
          item = [];
        },
      );
      return { ...entered(request, entry, order), request: null };
    },
  );
}
