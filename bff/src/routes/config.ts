import { changesHiddenGroup, ROUTES, saveConfigRequestSchema } from '@credo/shared';
import type { FastifyInstance } from 'fastify';
import { declare, personOf } from '../audit';
import { conflict, HttpError, parse } from '../errors';
import { readConfig, writeConfig } from '../records/config';
import { shownGroupsOf } from '../records/settings-shown';
import { codeOf, type Deps } from './request';

/** The company's own settings: read by whoever names the company, since the sign-in page is drawn by
 * them, and saved by whoever holds the settings right. */
export function registerConfigRoutes(
  app: FastifyInstance,
  { forClient, signedIn, mustCan }: Pick<Deps, 'forClient' | 'signedIn' | 'mustCan'>,
) {
  app.get(ROUTES.config, forClient, async (request) => {
    const doc = await readConfig(request.storage, codeOf(request));
    if (!doc) throw new HttpError(404, 'Not set up');
    return doc;
  });

  app.put(ROUTES.config, { ...forClient, config: { audit: 'config.save' } }, async (request) => {
    const who = await signedIn(request);
    const entry = declare(request, personOf(who), 'config');
    mustCan(who, 'settings.canEdit');
    const body = parse(saveConfigRequestSchema, request.body);
    const before = await readConfig(request.storage, codeOf(request));
    // A group credo does not show the company is not the company's to change, by its page or its API.
    // Asked only over the version read: a moved version is the write's 409, which offers the newer settings.
    const shown = await shownGroupsOf(request.storage);
    if (
      before &&
      body.version === before.version &&
      changesHiddenGroup(shown, before.config, body.config)
    )
      throw new HttpError(403, 'Forbidden');
    const result = await writeConfig(request.storage, body.config, body.version);
    if (result === 'moved') {
      throw conflict(await readConfig(request.storage, codeOf(request)));
    }
    entry.saved(before?.config ?? null, body.config);
    return await readConfig(request.storage, codeOf(request));
  });
}
