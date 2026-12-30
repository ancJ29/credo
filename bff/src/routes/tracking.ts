import {
  type CustomerLinkReply,
  customerRoutes,
  RECORD_DELETED,
  ROUTES,
  TRACKING_OFF,
  trackingAddress,
  trackingOn,
} from '@credo/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { HttpError } from '../errors';
import { customerLink, entryOf, everyRight, guarded, linkedOn } from '../guard';
import { giveLink, removeLink } from '../records/customer-link';
import { CUSTOMER_LIST } from '../records/lists';
import { readSettings } from '../records/settings';
import { trackedOrdersOf } from '../records/tracked-orders';
import { mustFind, readWhole } from '../records/whole';
import { codeOf, idOf } from './request';

/** Who makes a link can open it, so it shows nothing they may not see. */
const mayLink = everyRight('customers.canEdit', 'orders.canView');

/** The customer the address names, in the list, or a 404. */
async function namedCustomer(request: FastifyRequest) {
  const list = await readWhole(request.storage, CUSTOMER_LIST);
  return mustFind(list, idOf(request)).record;
}

/** A customer's private link: given and turned off by the company's people, and the one route it opens, which takes
 * no id and only reads. */
export function registerTrackingRoutes(
  app: FastifyInstance,
  { now, dateNow, linkKey }: { now: () => number; dateNow: () => number; linkKey: Buffer },
) {
  app.get(
    ROUTES.track,
    guarded(customerLink('the orders of the link’s own customer, read only, built field by field')),
    async (request, reply) => {
      reply.header('cache-control', 'no-store');
      return await trackedOrdersOf(request.storage, linkedOn(request), dateNow());
    },
  );

  app.post(
    customerRoutes.link(':id'),
    guarded(mayLink, { audit: 'customer.link', target: ':id' }),
    async (request): Promise<CustomerLinkReply> => {
      const entry = entryOf(request);
      const config = (await readSettings(request.storage))?.part('config')?.record;
      if (!config || !trackingOn(config)) {
        throw new HttpError(400, 'Bad request', { details: TRACKING_OFF });
      }
      const customer = await namedCustomer(request);
      const { handle, endsAt } = await giveLink(request.storage, linkKey, customer.id, now());
      // The act and whose it was: neither the secret nor the link is in the memo.
      entry.saved(null, { code: customer.code });
      return { link: trackingAddress(codeOf(request), handle), endsAt };
    },
  );

  app.delete(
    customerRoutes.link(':id'),
    guarded(mayLink, { audit: 'customer.linkOff', target: ':id' }),
    async (request) => {
      const entry = entryOf(request);
      const customer = await namedCustomer(request);
      await removeLink(request.storage, customer.id);
      entry.saved(null, { code: customer.code });
      return {};
    },
  );
}
