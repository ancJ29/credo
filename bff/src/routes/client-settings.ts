import {
  type ConfigDoc,
  clientPictureRoute,
  clientSettingsRoute,
  copyPictureRequestSchema,
  type CStorageClient,
  pictureAddress,
  type PictureKind,
  pictureKindSchema,
  recordKeys,
  saveConfigRequestSchema,
  storedPictureSchema,
} from '@credo/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { declare, operatorOf } from '../audit';
import { HttpError, parse } from '../errors';
import type { StoreOfLine, TenantStorage } from '../records/records';
import { clientOfCode } from './operator-company';
import { writePicture } from './pictures';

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
 * after, on the record `config` as the company's own save names it; no touch is asked, as for the
 * ticks, since the log keeps what was.
 *
 * A picture's save, in the same order, is the company's own steps after their check (`writePicture`):
 * the kind (404), the body and the picture (400), one write or removal over the tag read, a moved
 * tag a 409 holding the settings now. The entry names the picture's kind, never its bytes.
 *
 * A body that is a copy (`copyPictureRequestSchema`) takes the picture of the kind that another
 * client holds at the version named, inside credo, and saves it as a picture of this client by the
 * same steps (the 200 KB bound, an icon's sides and the 409 over the tag read are the company's
 * own). A source that is no client, moves, holds no picture of the kind or holds it at another
 * version is a 400 and nothing is written; a stored picture that does not parse is a fault. Nothing
 * is fetched: the file names credo's own address. The entry names where it came from, never bytes.
 */
export function registerClientSettingsRoutes(
  app: FastifyInstance,
  { storage, storeOfLine, operatorSignedIn, readConfig }: Deps,
) {
  /** The picture of a kind another client holds, or a 400: the client is none, moves or holds none of the kind. */
  const sourceOf = async (request: FastifyRequest, code: string, kind: PictureKind) => {
    let source: Awaited<ReturnType<typeof clientOfCode>>;
    try {
      source = await clientOfCode({ storage, storeOfLine }, request, code);
    } catch (error) {
      throw error instanceof HttpError ? new HttpError(400, 'Bad request') : error;
    }
    const record = await source.held.getRecord(recordKeys.tenant(source.id).picture(kind));
    if (!record) throw new HttpError(400, 'Bad request');
    return { record };
  };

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
      const entry = declare(request, operatorOf(operator), 'config', id);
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

  app.put<{ Params: { code: string; kind: string } }>(
    clientPictureRoute(':code', ':kind'),
    { config: { audit: 'client.picture' } },
    async (request): Promise<ConfigDoc> => {
      const operator = await operatorSignedIn(request);
      const { id, held } = await clientOfCode(
        { storage, storeOfLine },
        request,
        request.params.code,
      );
      // The act alone: a picture's bytes are never in the memo.
      const entry = declare(request, operatorOf(operator), request.params.kind, id);
      const copy = copyPictureRequestSchema.safeParse(request.body);
      if (copy.success) {
        const kind = pictureKindSchema.safeParse(request.params.kind);
        if (!kind.success) throw new HttpError(404, 'Not found');
        const source = await sourceOf(request, copy.data.from.code, kind.data);
        if (source.record.tag !== copy.data.from.version) throw new HttpError(400, 'Bad request');
        const stored = storedPictureSchema.safeParse(source.record.data);
        // A fault of the back end, as the picture's own read says.
        if (!stored.success) throw new Error('a picture record does not parse');
        await writePicture(
          held,
          request.params.code,
          kind.data,
          { ...stored.data, version: copy.data.version },
          readConfig,
        );
        entry.saved(null, {
          from: pictureAddress(copy.data.from.code, kind.data, source.record.tag),
        });
      } else {
        await writePicture(
          held,
          request.params.code,
          request.params.kind,
          request.body,
          readConfig,
        );
        entry.saved(null, null);
      }
      // The company may have no settings stored at all: then there is nothing to answer with.
      const doc = await readConfig(held, request.params.code);
      if (!doc) throw new HttpError(404, 'Not set up');
      return doc;
    },
  );
}
