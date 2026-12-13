import {
  type ClientSignInMethodsReply,
  clientSignInMethodsRoute,
  saveClientSignInMethodsRequestSchema,
} from '@credo/shared';
import type { FastifyInstance } from 'fastify';
import { writeSignInMethods } from '../records/sign-in-methods';
import { readSetup } from '../records/staff-records';
import { type OperatorDeps, registerClientSetting } from './client-setting';

/** The ways a company's people may sign in, as credo's operator sets them. Until the first save
 * they read as the stored setup left them, code + password on; no session is ended by a save. */
export const registerSignInMethodsRoutes = (app: FastifyInstance, deps: OperatorDeps) =>
  registerClientSetting(app, deps, {
    route: clientSignInMethodsRoute,
    audit: 'client.signInMethods',
    body: saveClientSignInMethodsRequestSchema,
    read: async (held): Promise<ClientSignInMethodsReply> => {
      const read = await readSetup(held);
      return { methods: read.methods, version: read.methodsVersion };
    },
    write: (held, body) => writeSignInMethods(held, body.methods, body.version),
    kept: (reply) => reply.methods,
  });
