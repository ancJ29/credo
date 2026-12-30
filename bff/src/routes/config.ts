import {
  changesHiddenGroup,
  ROUTES,
  saveConfigRequestSchema,
  settingsShownOf,
  slipOn,
  type TenantConfig,
  trackingOn,
} from '@credo/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { conflict, forbidden, HttpError, parse } from '../errors';
import { readConfig, writeConfig } from '../records/config';
import { entryOf, type GuardDeps, guarded, openInCompany, right } from '../guard';
import { codeOf } from './request';

/** The settings that hold a phone behind a tick, with whether the tick is on. */
const PHONED = [
  ['deliverySlip', slipOn],
  ['customerTracking', trackingOn],
] as const;

/** A save that turns such a setting off with no phone keeps the one stored: whoever read the settings before
 * signing in was not told it, and a page saves back the settings it read. */
function withPhoneKept(next: TenantConfig, stored: TenantConfig | undefined): TenantConfig {
  return PHONED.reduce((config, [field]) => {
    const phone = stored?.[field]?.phone;
    const setting = config[field];
    return phone && setting && !setting.on && !setting.phone
      ? { ...config, [field]: { ...setting, phone } }
      : config;
  }, next);
}

/** The company's own settings: read by whoever names the company, since the sign-in page is drawn by
 * them, and saved by whoever holds the settings right. The phone of a setting that is off (the slip's, the
 * customers' link's) is told to whoever is signed in alone. */
export function registerConfigRoutes(
  app: FastifyInstance,
  { signedIn }: Pick<GuardDeps, 'signedIn'>,
) {
  const isSignedIn = (request: FastifyRequest) =>
    signedIn(request, { renew: false }).then(
      () => true,
      (error: unknown) => {
        if (error instanceof HttpError && error.status === 401) return false;
        throw error;
      },
    );

  app.get(
    ROUTES.config,
    guarded(openInCompany('the sign-in page is drawn from the company’s settings')),
    async (request) => {
      const doc = await readConfig(request.storage, codeOf(request));
      if (!doc) throw new HttpError(404, 'Not set up');
      const hidden = PHONED.filter(([field, on]) => doc.config[field]?.phone && !on(doc.config));
      if (hidden.length === 0 || (await isSignedIn(request))) return doc;
      const off = Object.fromEntries(hidden.map(([field]) => [field, { on: false }]));
      return { ...doc, config: { ...doc.config, ...off } };
    },
  );

  app.put(
    ROUTES.config,
    guarded(right('settings.canEdit'), { audit: 'config.save', target: 'config' }),
    async (request) => {
      const entry = entryOf(request);
      const body = parse(saveConfigRequestSchema, request.body);
      const before = await readConfig(request.storage, codeOf(request));
      const config = withPhoneKept(body.config, before?.config);
      // A group credo does not show the company is not the company's to change, by its page or its API.
      // Asked only over the version read: a moved version is the write's 409, which offers the newer settings.
      if (
        before &&
        body.version === before.version &&
        changesHiddenGroup(settingsShownOf(before.shown), before.config, config)
      )
        throw forbidden();
      const result = await writeConfig(request.storage, config, body.version);
      if (result === 'moved') {
        throw conflict(await readConfig(request.storage, codeOf(request)));
      }
      entry.saved(before?.config ?? null, config);
      return await readConfig(request.storage, codeOf(request));
    },
  );
}
