import {
  type ClientFlowReply,
  clientFlowRoute,
  ROUTES,
  saveClientFlowRequestSchema,
} from '@credo/shared';
import type { FastifyInstance } from 'fastify';
import { conflict, forbidden, parse } from '../errors';
import { entryOf, guarded, rootOnly } from '../guard';
import { readFlowHeld, writeFlow } from '../records/flow';
import { groupIsShown } from '../records/settings-shown';
import { type OperatorDeps, registerClientSetting } from './client-setting';

/** The statuses, moves and rules of a company, as credo's operator sets them. Until the first save a
 * company runs the default, which the route reads whole so that it can be edited. A config the check
 * refuses is a 400 naming why, and the last good one stays; one already held that the check refuses is read as
 * it is, with its problem, and can be saved over. */
export const registerFlowRoutes = (app: FastifyInstance, deps: OperatorDeps) =>
  registerClientSetting(app, deps, {
    route: clientFlowRoute,
    audit: 'client.flow',
    body: saveClientFlowRequestSchema,
    read: async (held): Promise<ClientFlowReply> => await readFlowHeld(held),
    write: (held, body) => writeFlow(held, body.flow, body.version),
    kept: (reply) => reply.flow,
  });

/** The same config as the company's root reads and saves it, on the page "Statuses and rules": the
 * root's alone and only while credo shows the section, by the same steps and refusals as the operator's (the body, then the version, a 409
 * holding the config now) and an act of its own in the log. The operator's door and this one write
 * the one part over its version, so whoever saves second meets a 409. */
export function registerFlowSetupRoutes(app: FastifyInstance) {
  app.get(ROUTES.flowSetup, guarded(rootOnly), async (request) => {
    return await readFlowHeld(request.storage);
  });

  app.put(
    ROUTES.flowSetup,
    guarded(rootOnly, { audit: 'flow.setup', target: 'setup' }),
    async (request) => {
      const entry = entryOf(request);
      // The statuses and rules are the section "Statuses and rules": refused while credo does not show it.
      if (!(await groupIsShown(request.storage, 'flow'))) throw forbidden();
      const body = parse(saveClientFlowRequestSchema, request.body);
      const was = await readFlowHeld(request.storage);
      if (was.version !== body.version) throw conflict(was);
      if ((await writeFlow(request.storage, body.flow, body.version)) === 'moved') {
        throw conflict(await readFlowHeld(request.storage));
      }
      const now = await readFlowHeld(request.storage);
      entry.saved(was.flow, now.flow);
      return now;
    },
  );
}
