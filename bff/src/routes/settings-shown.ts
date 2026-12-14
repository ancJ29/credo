import {
  type ClientSettingsShownReply,
  clientSettingsShownRoute,
  saveClientSettingsShownRequestSchema,
  settingsShownOf,
} from '@credo/shared';
import type { FastifyInstance } from 'fastify';
import { readSettingsShown, writeSettingsShown } from '../records/settings-shown';
import { type OperatorDeps, registerClientSetting } from './client-setting';

/** The groups of its Settings a company is shown, as credo's operator chooses them. Until the first
 * save a company is shown every group. */
export const registerSettingsShownRoutes = (app: FastifyInstance, deps: OperatorDeps) =>
  registerClientSetting(app, deps, {
    route: clientSettingsShownRoute,
    audit: 'client.settingsShown',
    body: saveClientSettingsShownRequestSchema,
    read: async (held): Promise<ClientSettingsShownReply> => {
      const read = await readSettingsShown(held);
      return { shown: settingsShownOf(read?.shown), version: read?.version ?? null };
    },
    write: (held, body) => writeSettingsShown(held, body.shown, body.version),
    kept: (reply) => reply.shown,
  });
