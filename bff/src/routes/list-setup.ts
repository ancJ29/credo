import {
  type ActionId,
  clientCustomerSetupRoute,
  clientDeliveryFieldsRoute,
  clientOrderFieldsRoute,
  clientProductSetupRoute,
  ROUTES,
  saveListSetupRequestSchema,
  type SetupList,
} from '@credo/shared';
import type { FastifyInstance } from 'fastify';
import { forbidden, parse } from '../errors';
import { copyNow } from '../records/copies';
import { registerCopy } from './copies';
import { entryOf, guarded, rootOnly, whoOf } from '../guard';
import { readListSetup, saveListSetup } from '../records/list-setup';
import { groupIsShown } from '../records/settings-shown';
import { type OperatorDeps, registerClientSetting } from './client-setting';

/** Each list's own fields: the root's route, the operator's, and the acts each leaves in the log. */
const LISTS = {
  customers: {
    route: ROUTES.customerSetup,
    clientRoute: clientCustomerSetupRoute,
    own: 'customer.setup',
    operator: 'client.customerSetup',
  },
  products: {
    route: ROUTES.productSetup,
    clientRoute: clientProductSetupRoute,
    own: 'product.setup',
    operator: 'client.productSetup',
  },
  orders: {
    route: ROUTES.orderFields,
    clientRoute: clientOrderFieldsRoute,
    own: 'order.fieldSetup',
    operator: 'client.orderFieldSetup',
  },
  deliveries: {
    route: ROUTES.deliveryFields,
    clientRoute: clientDeliveryFieldsRoute,
    own: 'delivery.fieldSetup',
    operator: 'client.deliveryFieldSetup',
  },
} as const satisfies Record<
  SetupList,
  { route: string; clientRoute: (code: string) => string; own: ActionId; operator: ActionId }
>;

/** The lists' own fields: read, and saved. The root's alone, as the staff setup is: a read needs
 * no more than the root, and a save is refused while credo does not show the company the list's
 * group (Customers, Products). Everybody else gets the definitions in the copy `list-fields`. */
export function registerListSetupRoutes(app: FastifyInstance, { build }: { build: string }) {
  // The copy alone, for a reader that is not the app; the app's own is the minute's call.
  registerCopy(app, 'list-fields', (request) =>
    copyNow(request.storage, 'list-fields', build, undefined, whoOf(request)),
  );

  for (const list of Object.keys(LISTS) as SetupList[]) {
    const { route, own } = LISTS[list];
    app.get(route, guarded(rootOnly), async (request) => {
      return await readListSetup(request.storage, list);
    });

    app.put(route, guarded(rootOnly, { audit: own, target: 'setup' }), async (request) => {
      const entry = entryOf(request);
      if (!(await groupIsShown(request.storage, list))) throw forbidden();
      const body = parse(saveListSetupRequestSchema, request.body);
      const { before, after, served } = await saveListSetup(request.storage, list, body);
      entry.saved(before, after);
      return served;
    });
  }
}

/** What credo's operator sets for a company's lists: the same fields, by the same steps and refusals as the
 * root's save (`saveListSetup`), in the root's place and with an act of its own in the log. The operator
 * sets them whether or not credo shows the company the group, as for the staff setup. */
export const registerClientListSetupRoutes = (app: FastifyInstance, deps: OperatorDeps) => {
  for (const list of Object.keys(LISTS) as SetupList[]) {
    registerClientSetting(app, deps, {
      route: LISTS[list].clientRoute,
      audit: LISTS[list].operator,
      body: saveListSetupRequestSchema,
      read: (held) => readListSetup(held, list),
      // `saveListSetup` refuses a moved version itself, a 409 holding the setup now.
      write: async (held, body) => {
        const { served } = await saveListSetup(held, list, body);
        return { version: served.version };
      },
      kept: (reply) => reply.setup,
    });
  }
};
