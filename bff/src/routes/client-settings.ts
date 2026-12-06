import {
  type ConfigDoc,
  clientSettingsRoute,
  type CStorageClient,
  recordKeys,
  saveConfigRequestSchema,
} from '@credo/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { declare, operatorOf } from '../audit';
import { HttpError, parse } from '../errors';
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
 *
 * The save, in the same order: the body by `saveConfigRequestSchema` (400 naming the field; every
 * value checked again by the schema the company's own save reads), the settings before, one write
 * over the version the page read. A version that has moved, before or at the write, is a 409 that
 * holds the settings as they are now and writes nothing. The entry holds the settings before and
 * after; no touch is asked, as for the ticks, since the log keeps what was.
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

  app.put<{ Params: { code: string } }>(
    clientSettingsRoute(':code'),
    { config: { audit: 'client.settings' } },
    async (request): Promise<ConfigDoc> => {
      const operator = await operatorSignedIn(request);
      const { id, held } = await clientOfCode(
        { storage, storeOfLine },
        request,
        request.params.code,
      );
      const entry = declare(request, operatorOf(operator), id, id);
      const body = parse(saveConfigRequestSchema, request.body);
      const before = await readConfig(held, request.params.code);
      const result = await held.putRecord(recordKeys.tenant(id).config, body.config, body.version);
      if (result === 'moved') {
        throw new HttpError(409, 'Conflict', {
          current: await readConfig(held, request.params.code),
        });
      }
      entry.saved(before?.config ?? null, body.config);
      // Just written, so it is there: the read gives the version it now holds.
      return (await readConfig(held, request.params.code)) as ConfigDoc;
    },
  );
}
