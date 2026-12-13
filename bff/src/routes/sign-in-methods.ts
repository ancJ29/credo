import {
  type ClientSignInMethodsReply,
  clientSignInMethodsRoute,
  saveClientSignInMethodsRequestSchema,
} from '@credo/shared';
import type { FastifyInstance } from 'fastify';
import { readSignInMethods, writeSignInMethods } from '../records/sign-in-methods';
import { type OperatorDeps, registerClientSetting } from './client-setting';

/** The ways a company's people may sign in, as credo's operator sets them. No session is ended by a
 * save. */
export const registerSignInMethodsRoutes = (app: FastifyInstance, deps: OperatorDeps) =>
  registerClientSetting(app, deps, {
    route: clientSignInMethodsRoute,
    audit: 'client.signInMethods',
    body: saveClientSignInMethodsRequestSchema,
    read: async (held): Promise<ClientSignInMethodsReply> => {
      const { methods, tag } = await readSignInMethods(held);
      return { methods, version: tag };
    },
    write: (held, body) => writeSignInMethods(held, body.methods, body.version),
    kept: (reply) => reply.methods,
  });
