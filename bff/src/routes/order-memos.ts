import {
  keepsMemos,
  mayDelete,
  MEMO_LATE,
  memoRequestSchema,
  MEMOS_FULL,
  MEMOS_MAX,
  MEMOS_OFF,
  type OrderDoc,
  type OrderMemo,
  orderRoutes,
} from '@credo/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { type Entry } from '../audit';
import { HttpError, parse } from '../errors';
import { entryOf, guarded, right } from '../guard';
import { actorOf } from '../records/actor';
import { listOf } from '../records/filed';
import { readSettings } from '../records/settings';
import { change, mustFind } from '../records/whole';
import { type Deps, filedIdOf, paramsOf } from './request';

/** A write of an order's memos, beside its record: the order's version stays, so no press on the order made
 * from a page that has not read the memo is refused. `next` gives the memos as they stand after, or none where
 * nothing is written. `own` tells by this act's memo alone whether the memos read after a lost answer hold its
 * change, since a colleague may have written one meanwhile. The entry names the order's record and never a word
 * of a memo. */
async function memoWrite(
  request: FastifyRequest,
  entry: Entry,
  id: string,
  next: (memos: OrderMemo[]) => OrderMemo[] | undefined,
  own: (memos: OrderMemo[]) => boolean,
) {
  const saved = await change(request, listOf('orders', id), (list) => {
    const found: OrderDoc = mustFind(list, id);
    const memos = next(found.memos ?? []);
    if (memos === undefined) return { answer: { doc: found, wrote: false } };
    const fields = { memos: memos.length === 0 ? undefined : memos };
    const landed = (held: object) => own((held as OrderDoc).memos ?? []);
    return {
      beside: { id, fields, landed },
      answer: { doc: { ...found, ...fields }, wrote: true },
    };
  });
  const { doc, wrote } = saved.answer;
  if (wrote) entry.saved(doc.record, doc.record);
  else request.audit = [];
  return { ...doc, copy: saved.copy, request: null };
}

/** The memos staff leave each other on an order, in every state of it, for whoever may see orders
 * (`order-memos.ts` in `shared`). */
export function registerOrderMemoRoutes(app: FastifyInstance, { now }: Pick<Deps, 'now'>) {
  /** A memo written. Its id is the page's, so a press again is the same memo, answered as it stands. */
  app.post(
    orderRoutes.memos(':id'),
    guarded(right('orders.canView'), { audit: 'order.memo', target: ':id' }),
    async (request) => {
      const entry = entryOf(request);
      const body = parse(memoRequestSchema, request.body);
      const id = filedIdOf(request, 'orders');
      const by = await actorOf(request);
      const at = now();
      // Off unless ticked, so no record of settings is off too.
      const config = (await readSettings(request.storage))?.part('config')?.record;
      const written = (memos: OrderMemo[]) => memos.some((one) => one.id === body.id);
      const next = (memos: OrderMemo[]) => {
        if (written(memos)) return undefined;
        if (!config || !keepsMemos(config)) {
          throw new HttpError(400, 'Bad request', { details: MEMOS_OFF });
        }
        if (memos.length >= MEMOS_MAX) {
          throw new HttpError(400, 'Bad request', { details: MEMOS_FULL });
        }
        return [...memos, { id: body.id, at, by, text: body.text }];
      };
      return await memoWrite(request, entry, id, next, written);
    },
  );

  /** A memo deleted by its writer, shortly after: nothing of it stays. One gone already is answered as it
   * stands; another person's is a 403, the owner's asking too. Allowed with the setting turned off since. */
  app.delete(
    orderRoutes.memo(':id', ':memoId'),
    guarded(right('orders.canView'), { audit: 'order.memoDelete', target: ':id' }),
    async (request) => {
      const entry = entryOf(request);
      const id = filedIdOf(request, 'orders');
      const { memoId } = paramsOf(request);
      const by = await actorOf(request);
      const at = now();
      const gone = (memos: OrderMemo[]) => !memos.some((one) => one.id === memoId);
      const next = (memos: OrderMemo[]) => {
        const held = memos.find((one) => one.id === memoId);
        if (!held) return undefined;
        if (held.by.id !== by.id) throw new HttpError(403, 'Forbidden');
        if (!mayDelete(held, by.id, at)) {
          throw new HttpError(400, 'Bad request', { details: MEMO_LATE });
        }
        return memos.filter((one) => one !== held);
      };
      return await memoWrite(request, entry, id, next, gone);
    },
  );
}
