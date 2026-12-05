import { type ConfigDoc, clientSettingsRoute, type CStorageClient } from '@credo/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { HttpError } from '../errors';
import type { StoreOfLine, TenantStorage } from '../records/records';
import { clientOfCode } from './operator-company';

type Deps = {
  storage: CStorageClient;
  /** The store the line's company stands on, or the refusal its state answers. */
  storeOfLine: StoreOfLine;
  /** The operator's live session, or a 401. */
  operatorSignedIn: (request: FastifyRequest) => Promise<{ id: string; name: string }>;
  /** The settings' doc as the company is served it: the settings, their version and the pictures. */
  readConfig: (storage: TenantStorage, code: string) => Promise<ConfigDoc | null>;
};

/**
 * A client's settings (its brand and languages), as credo's operator reads them to take them away
 * as a file. In order, as the switches' route: the operator's session (401), the code (400 if
 * malformed, 404 if unknown, 409 while the client moves), then the settings as the company's own
 * `GET /api/config` serves them; none stored is a 404. A read: no entry.
 */
export function registerClientSettingsRoutes(
  app: FastifyInstance,
  { storage, storeOfLine, operatorSignedIn, readConfig }: Deps,
) {
  app.get<{ Params: { code: string } }>(
    clientSettingsRoute(':code'),
    async (request): Promise<ConfigDoc> => {
      await operatorSignedIn(request);
      const { held } = await clientOfCode({ storage, storeOfLine }, request, request.params.code);
      const doc = await readConfig(held, request.params.code);
      if (!doc) throw new HttpError(404, 'Not set up');
      return doc;
    },
  );
}
