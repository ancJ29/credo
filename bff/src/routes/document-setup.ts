import {
  type ActionId,
  clientDeliverySetupRoute,
  clientOrderSetupRoute,
  type DocumentSetupKind,
  ROUTES,
  saveDocumentSetupRequestSchema,
} from '@credo/shared';
import type { FastifyInstance } from 'fastify';
import { forbidden, parse } from '../errors';
import { entryOf, guarded, rootOnly } from '../guard';
import { readDocumentSetup, saveDocumentSetup } from '../records/document-setup';
import { groupIsShown } from '../records/settings-shown';
import { type OperatorDeps, registerClientSetting } from './client-setting';

/** Each kind's route and the act its save leaves in the log, and the operator's route and act. */
const KINDS = {
  orders: {
    route: ROUTES.orderSetup,
    own: 'order.setup',
    clientRoute: clientOrderSetupRoute,
    operator: 'client.orderSetup',
  },
  deliveries: {
    route: ROUTES.deliverySetup,
    own: 'delivery.setup',
    clientRoute: clientDeliverySetupRoute,
    operator: 'client.deliverySetup',
  },
} as const satisfies Record<
  DocumentSetupKind,
  { route: string; own: ActionId; clientRoute: (code: string) => string; operator: ActionId }
>;

/** The code format of orders and of delivery requests: read, and saved. The root's alone, and only
 * while credo's operator ticks the kind's section. The operator sets them too, for a company, in the
 * root's place and without asking the ticks (`registerClientDocumentSetupRoutes`, below). */
export function registerDocumentSetupRoutes(app: FastifyInstance) {
  for (const kind of Object.keys(KINDS) as DocumentSetupKind[]) {
    const { route, own } = KINDS[kind];
    app.get(route, guarded(rootOnly), async (request) => {
      return await readDocumentSetup(request.storage, kind);
    });

    app.put(route, guarded(rootOnly, { audit: own, target: 'setup' }), async (request) => {
      const entry = entryOf(request);
      // The codes are the section of their kind's own (Orders, Delivery notes): refused while credo does not show it.
      if (!(await groupIsShown(request.storage, kind))) throw forbidden();
      const body = parse(saveDocumentSetupRequestSchema, request.body);
      const { before, after, served } = await saveDocumentSetup(request.storage, kind, body);
      entry.saved(before, after);
      return served;
    });
  }
}

/** What credo's operator sets for a company's codes: the same format, by the same steps and refusals as the
 * root's save (`saveDocumentSetup`), in the root's place and with an act of its own in the log. The operator
 * sets them whether or not credo shows the company the section, as for the lists' fields. */
export const registerClientDocumentSetupRoutes = (app: FastifyInstance, deps: OperatorDeps) => {
  for (const kind of Object.keys(KINDS) as DocumentSetupKind[]) {
    registerClientSetting(app, deps, {
      route: KINDS[kind].clientRoute,
      audit: KINDS[kind].operator,
      body: saveDocumentSetupRequestSchema,
      read: (held) => readDocumentSetup(held, kind),
      // `saveDocumentSetup` refuses a moved version itself, a 409 holding the setup now.
      write: async (held, body) => {
        const { served } = await saveDocumentSetup(held, kind, body);
        return { version: served.version };
      },
      kept: (reply) => reply.setup,
    });
  }
};
