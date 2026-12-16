import { type ClientFlowReply, clientFlowRoute, saveClientFlowRequestSchema } from '@credo/shared';
import type { FastifyInstance } from 'fastify';
import { readFlowHeld, writeFlow } from '../records/flow';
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
