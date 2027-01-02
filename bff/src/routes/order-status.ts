import {
  asShown,
  correctable,
  countReplaces,
  correctedLines,
  correctionStands,
  PICKS_REFUSED,
  correctOrderRequestSchema,
  FLOW_KINDS,
  goneProduct,
  unpricedProduct,
  moveStatusRequestSchema,
  markedNote,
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
  repacksOnCorrect,
  repackTo,
  sameGoods,
  messagedAs,
  NO_LINES_REFUSED,
} from '@credo/shared';
import type { FastifyInstance } from 'fastify';
import { entered } from '../audit';
import { conflict, HttpError, parse } from '../errors';
import { entryOf, guarded, right, step, whoOf } from '../guard';
import { readListSetup } from '../records/list-setup';
import { byItself, mustBegin, mustPress } from '../records/asked';
import { settingOn } from '../records/config';
import { findFiled, listOf } from '../records/filed';
import { readFlowAndPresses } from '../records/flow';
import { readSettings } from '../records/settings';
import { PRODUCT_LIST } from '../records/lists';
import { change, mustFind, readWhole, saveOver } from '../records/whole';
import { mustHaveArrived } from '../records/order-photos';
import { mendOrder, pressOrder } from './press-order';
import { mustTakeMessage } from '../records/orders';
import { filedIdOf, type Deps } from './request';

/** The acts that move or mark an order once it is added (a status, back to draft, a correction and the like), beside the
 * order routes it leaves (`orders.ts`), its goods coming back (`order-return.ts`) and its leaving with no driver
 * (`order-outside.ts`). */
export function registerOrderStatusRoutes(
  app: FastifyInstance,
  { now, dateNow }: Pick<Deps, 'now'> & { dateNow: () => number },
) {
  /** An order moved to another of the company's statuses inside its stage (who the step's list names, else
   * `orders.canEdit`), over the version read: the engine says whether the company's map allows it, and what the move sets off (a rule of the
   * company's on the delivery) is written with it. A move pressed again after its answer was lost, the order
   * already standing there, is answered as it stands. */
  app.post(
    orderRoutes.status(':id'),
    guarded(step('orders.canEdit', 'orders.canView'), { audit: 'order.status', target: ':id' }),
    async (request) => {
      const body = parse(moveStatusRequestSchema, request.body);
      const rules = await readFlowAndPresses(request.storage);
      const press = { press: 'move', kind: 'order', to: body.status } as const;
      const passing = mustBegin(whoOf(request), rules, press);
      const id = filedIdOf(request, 'orders');
      const held = await findFiled(request.storage, 'orders', id);
      const asked = passing(held.v === body.version ? held.record : undefined);
      return pressOrder(
        request,
        held.record,
        (lookup, flow) => {
          const found = mustFind(lookup(listOf('orders', id)), id);
          if (found.v !== body.version) {
            if (statusOf(FLOW_KINDS, flow, 'order', found.record) === body.status) return [];
            throw conflict(found);
          }
          if (countReplaces(flow, found.record, body.status)) {
            throw new HttpError(409, 'Conflict', { details: 'flow:count-first' });
          }
          const move = { kind: 'order', id, move: body.status } as const;
          // back at the counting step by hand, the goods are counted anew
          const { count, ...uncounted } = found.record;
          return count && body.status === flow.kinds['order']?.count?.at
            ? [{ kind: 'order', id, touch: uncounted }, move]
            : [move];
        },
        { now, dateNow },
        asked,
        rules.flow,
      );
    },
  );

  /** A confirmed order taken back to draft (who the list of "draft" names, else `orders.canEdit`), over the version read, while nothing of it has left
   * (`mayReopen`): its waiting delivery is cancelled with it and its goods are freed by the engine. A press again
   * after its answer was lost, the order already a draft, is answered as it stands; a moved version or an order that
   * may not go back is a 409. */
  app.post(
    orderRoutes.reopen(':id'),
    guarded(step('orders.canEdit', 'orders.canView'), { audit: 'order.reopen', target: ':id' }),
    async (request) => {
      const body = parse(reopenOrderRequestSchema, request.body);
      const rules = await readFlowAndPresses(request.storage);
      const asked = mustPress(whoOf(request), rules, { press: 'reopen' });
      const id = filedIdOf(request, 'orders');
      const held = await findFiled(request.storage, 'orders', id);
      return pressOrder(
        request,
        held.record,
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
            count: _count,
            givenUp: _givenUp,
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
        { now, dateNow },
        asked,
        rules.flow,
      );
    },
  );

  /** A confirmed order's lines, note and message put right over the version read (`orders.canEdit`), before its goods are set
   * aside: the order and its live delivery are one write (the delivery carries the same lines, total and note), and
   * the one who acts next is told, by the mark `corrected` on the delivery (`markedNote`: only where what its driver
   * reads changed) or, with none live, on the order. A line
   * kept keeps its price; a line added takes today's. A press again after its answer was lost, the order already
   * holding those lines, that note and that message (`correctionStands`), is answered as it stands; a moved version otherwise, or
   * an order that may no longer be put right (`correctable`), is a 409 as it is now. */
  app.put(
    orderRoutes.correct(':id'),
    guarded(right('orders.canEdit'), { audit: 'order.correct', target: ':id' }),
    async (request) => {
      const body = parse(correctOrderRequestSchema, request.body);
      const id = filedIdOf(request, 'orders');
      const { storage } = request;
      const held = await findFiled(storage, 'orders', id);
      const link = held.record.request;
      const products = (await readWhole(storage, PRODUCT_LIST)).records.map(({ record }) => record);
      const settings = await readSettings(storage);
      const pricesRequired = settingOn(settings, pricesOn);
      const config = settings?.part('config')?.record;
      const repacks = config !== undefined && repacksOnCorrect(config);
      const fields = body.lines.some((line) => line.cells !== undefined)
        ? (await readListSetup(storage, 'products')).setup.customFields
        : [];
      const who = whoOf(request);
      await mustTakeMessage(storage, body, held.record);
      // the message the save would leave names no photo that has not arrived
      if (body.message) await mustHaveArrived(storage, { ...held.record, message: body.message });
      return pressOrder(
        request,
        held.record,
        (lookup, flow) => {
          const found = mustFind(lookup(listOf('orders', id)), id);
          const live = link
            ? lookup(listOf('deliveries', link.id)).records.find(
                ({ record }) => record.id === link.id,
              )?.record
            : undefined;
          if (found.v !== body.version) {
            if (correctionStands(found.record, body)) return [];
            throw conflict(found);
          }
          if (!correctable(found.record, live)) throw conflict(found);
          // an order never loses its products: an empty list is saved only on one that has none
          if (body.lines.length === 0 && found.record.lines.length > 0) {
            throw new HttpError(400, 'Bad request', { details: NO_LINES_REFUSED });
          }
          const priced = correctedLines(
            found.record.lines,
            body.lines,
            products,
            pricesRequired,
            fields,
          );
          if (priced.kind !== 'priced') {
            throw new HttpError(400, 'Bad request', {
              details:
                priced.kind === 'unknown'
                  ? goneProduct(priced.productId)
                  : priced.kind === 'unpriced'
                    ? unpricedProduct(priced.productId)
                    : priced.kind === 'picks'
                      ? PICKS_REFUSED
                      : 'a total the app can hold',
            });
          }
          const corrected = { at: now(), by: who.name };
          const { lines, total } = priced;
          const { corrected: _read, count, givenUp, ...rest } = found.record;
          // other goods than were counted: counted anew, and what was given up of the old ones says nothing of them
          const counted = sameGoods(found.record.lines, lines)
            ? { ...(count ? { count } : {}), ...(givenUp ? { givenUp } : {}) }
            : {};
          const next: Order = notedAs(
            messagedAs(
              { ...rest, ...counted, lines, total, ...(live ? {} : { corrected }) },
              body.message,
            ),
            body.note,
          );
          const to = repacks ? repackTo(flow, found.record, lines, body.message) : undefined;
          return [
            { kind: 'order', id, touch: next, to },
            ...(live
              ? [
                  {
                    kind: 'request' as const,
                    id: live.id,
                    // the note takes the message only while the order has no line: with products typed the driver
                    // has the goods, and the message leaves it
                    touch: markedNote(
                      live,
                      notedAs(
                        // what is left to collect is worked out again from the new total: it has no earlier part
                        withToCollect(
                          {
                            ...messagedAs(live, lines.length === 0 ? body.message : null),
                            lines,
                            total,
                          },
                          // with no total nothing is kept, whatever the figure
                          total! - freeOf(found.record, [], new Set()),
                        ),
                        next.note ?? '',
                      ),
                      corrected.at,
                      corrected.by,
                    ),
                  },
                ]
              : []),
          ];
        },
        { now, dateNow },
        byItself(),
      );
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
      const body = parse(urgentOrderRequestSchema, request.body);
      const id = filedIdOf(request, 'orders');
      const held = await findFiled(request.storage, 'orders', id);
      const link = held.record.request;
      const flagged = <R extends { urgent?: true }>(record: R): R => {
        const { urgent: _was, ...rest } = record;
        return (body.urgent ? { ...rest, urgent: true } : rest) as R;
      };
      return await mendOrder(
        request,
        held.record,
        (list, lookup) => {
          const found = mustFind(list, id);
          const live = link
            ? lookup(listOf('deliveries', link.id)).records.find(
                ({ record }) => record.id === link.id,
              )?.record
            : undefined;
          if (!orderOpen(asShown(found.record, live))) throw conflict(found);
          return saveOver(list, id, body.version, flagged);
        },
        (note) => {
          const order = flagged(note.order);
          return order.urgent === note.order.urgent ? undefined : { ...note, order };
        },
      );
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
