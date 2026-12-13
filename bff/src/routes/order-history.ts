import {
  type ActivityClient,
  deliveryIdsOf,
  daySchema,
  ORDER_HISTORY_PAGE,
  ORDER_HISTORY_PAGES,
  orderActsOf,
  orderRoutes,
  recordKeys,
  type ReadEntry,
} from '@credo/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { HttpError } from '../errors';
import { paramsOf, type Deps } from './staff';

const idSchema = z.uuid();

/**
 * Who acted on an order, newest first: the order's own entries and those of each delivery it ever
 * had (their ids stand in the order's own entries), each turned to a line by `orderActsOf`. Read to
 * the end: a log that does not answer, or an order with more entries than the pages allow, is a 503,
 * never a part of the list as if it were whole.
 */
export function registerOrderHistory(
  app: FastifyInstance,
  deps: Pick<Deps, 'forClient' | 'signedIn' | 'mustCan'> & { activity: ActivityClient | null },
) {
  const { forClient, signedIn, mustCan, activity } = deps;

  async function readAll(request: FastifyRequest, targetId: string): Promise<ReadEntry[]> {
    const entries: ReadEntry[] = [];
    let after: string | undefined;
    for (let page = 0; page < ORDER_HISTORY_PAGES; page += 1) {
      const read = await activity!
        .readTarget(request.tenantId, targetId, { after, limit: ORDER_HISTORY_PAGE })
        .catch((error: unknown) => {
          request.log.warn({ err: error }, 'the audit service did not give an order’s history');
          throw new HttpError(503, 'Service unavailable');
        });
      entries.push(...read.entries);
      if (read.next === null) return entries;
      after = read.next;
    }
    request.log.warn('an order’s history is longer than the pages allow');
    throw new HttpError(503, 'Service unavailable');
  }

  app.get(orderRoutes.history(':day', ':id'), forClient, async (request) => {
    mustCan(await signedIn(request), 'orders.canView');
    const { day, id } = paramsOf(request);
    if (!daySchema.safeParse(day).success || !idSchema.safeParse(id).success) {
      throw new HttpError(404, 'Not found');
    }
    const order = await request.storage.getRecord(
      recordKeys.tenant(request.tenantId).order(day, id),
    );
    if (!order) throw new HttpError(404, 'Not found');
    if (!activity) throw new HttpError(503, 'Service unavailable');
    const own = await readAll(request, id);
    const entries = [...own];
    for (const deliveryId of deliveryIdsOf(own))
      entries.push(...(await readAll(request, deliveryId)));
    return { lines: orderActsOf(entries) };
  });
}
