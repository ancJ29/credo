import {
  type ClientSettingsShownReply,
  clientSettingsShownRoute,
  saveClientSettingsShownRequestSchema,
  settingsShownOf,
  type SettingsShown,
  type ShownGroup,
} from '@credo/shared';
import type { FastifyInstance } from 'fastify';
import { readSettingsShown, writeSettingsShown } from '../records/settings-shown';
import { type OperatorDeps, registerClientSetting } from './client-setting';

const definedOnly = (ticks: Partial<Record<ShownGroup, boolean | undefined>>) =>
  Object.fromEntries(
    Object.entries(ticks).filter(([, on]) => on !== undefined),
  ) as Partial<SettingsShown>;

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
    // The ticks it names over those held (or read as held where none were saved): a page left open across a
    // release, naming five, closes none of the others.
    write: async (held, body) =>
      writeSettingsShown(
        held,
        { ...settingsShownOf((await readSettingsShown(held))?.shown), ...definedOnly(body.shown) },
        body.version,
      ),
    kept: (reply) => reply.shown,
  });
