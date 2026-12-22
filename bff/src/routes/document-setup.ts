import {
  type ActionId,
  type DocumentSetupKind,
  ROUTES,
  saveDocumentSetupRequestSchema,
} from '@credo/shared';
import type { FastifyInstance } from 'fastify';
import { forbidden, parse } from '../errors';
import { entryOf, guarded, rootOnly } from '../guard';
import { readDocumentSetup, saveDocumentSetup } from '../records/document-setup';
import { groupIsShown } from '../records/settings-shown';

/** Each kind's route and the act its save leaves in the log. */
const KINDS = {
  orders: { route: ROUTES.orderSetup, own: 'order.setup' },
  deliveries: { route: ROUTES.deliverySetup, own: 'delivery.setup' },
} as const satisfies Record<DocumentSetupKind, { route: string; own: ActionId }>;

/** The code format of orders and of delivery requests: read, and saved. The root's alone, and only
 * while credo's operator ticks the kind's section; the operator's own routes never ask. */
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
