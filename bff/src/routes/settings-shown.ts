import {
  type ClientSettingsShownReply,
  clientSettingsShownRoute,
  type CStorageClient,
  saveClientSettingsShownRequestSchema,
  settingsShownOf,
} from '@credo/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { declare, operatorOf } from '../audit';
import { HttpError, parse } from '../errors';
import { readSettingsShown, writeSettingsShown } from '../records/settings-shown';
import { type StoreOfLine, tenantStorage } from '../records/records';
import { clientOfCode } from './operator-company';

type Deps = {
  storage: CStorageClient;
  /** The store the line's company stands on, or the refusal its state answers. */
  storeOfLine: StoreOfLine;
  /** The operator's live session, or a 401. */
  operatorSignedIn: (request: FastifyRequest) => Promise<{ id: string; name: string }>;
};

/**
 * The groups of its Settings a company is shown, as credo's operator chooses them: read, and saved
 * over the tag read. In order, as the sign-in methods' route: the operator's session (401), the
 * code (400 if malformed, 404 if unknown), the line's store (409 while the company moves), then the
 * body (400) and the record. Until the first save a company is shown every group. A save over a tag
 * that has moved is a 409 that holds the groups as they are now; no touch is asked, since the save
 * erases nothing and the same page undoes it.
 */
export function registerSettingsShownRoutes(
  app: FastifyInstance,
  { storage, storeOfLine, operatorSignedIn }: Deps,
) {
  const companyOf = (request: FastifyRequest, code: string) =>
    clientOfCode({ storage, storeOfLine }, request, code);

  const shownOf = async (
    held: ReturnType<typeof tenantStorage>,
  ): Promise<ClientSettingsShownReply> => {
    const read = await readSettingsShown(held, held.tenantId);
    return { shown: settingsShownOf(read?.shown), version: read?.tag ?? null };
  };

  app.get<{ Params: { code: string } }>(
    clientSettingsShownRoute(':code'),
    async (request): Promise<ClientSettingsShownReply> => {
      await operatorSignedIn(request);
      const { held } = await companyOf(request, request.params.code);
      return await shownOf(held);
    },
  );

  app.put<{ Params: { code: string } }>(
    clientSettingsShownRoute(':code'),
    { config: { audit: 'client.settingsShown' } },
    async (request): Promise<ClientSettingsShownReply> => {
      const operator = await operatorSignedIn(request);
      const { id, held } = await companyOf(request, request.params.code);
      const entry = declare(request, operatorOf(operator), id, id);
      const body = parse(saveClientSettingsShownRequestSchema, request.body);
      const was = await shownOf(held);
      const conflict = (current: ClientSettingsShownReply) =>
        new HttpError(409, 'Conflict', { current });
      if (was.version !== body.version) throw conflict(was);
      const saved = await writeSettingsShown(held, id, body.shown, body.version);
      if (saved === 'moved') throw conflict(await shownOf(held));
      const now = await shownOf(held);
      entry.saved(was.shown, now.shown);
      return now;
    },
  );
}
