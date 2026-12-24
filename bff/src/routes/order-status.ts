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
  orderRoutes,
  seenRequestSchema,
  mayReopen,
  reopenOrderRequestSchema,
  statusOf,
  urgentOrderRequestSchema,
  freeOf,
  withToCollect,
  pricesOn,
} from '@credo/shared';
import type { FastifyInstance } from 'fastify';
import { entered } from '../audit';
import { conflict, HttpError, parse } from '../errors';
import { entryOf, guarded, right, whoOf } from '../guard';
import { readSettingOn } from '../records/config';
import { findFiled, listOf } from '../records/filed';
import { readFlow } from '../records/flow';
import { flowAct, stampOf } from '../records/flow-act';
import { PRODUCT_LIST } from '../records/lists';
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

/** The acts that move or mark an order once it is added (a status, back to draft, a correction and the like), beside the
 * order routes it leaves (`orders.ts`), its goods coming back (`order-return.ts`) and its leaving with no driver
 * (`order-outside.ts`). */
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
      const pricesRequired = await readSettingOn(storage, pricesOn);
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
}
