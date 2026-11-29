import {
  clientCodeSchema,
  type ClientSignInMethodsReply,
  clientSignInMethodsRoute,
  type CStorageClient,
  recordKeys,
  saveClientSignInMethodsRequestSchema,
  storedClientSchema,
} from '@credo/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { declare, operatorOf } from '../audit';
import { HttpError, parse } from '../errors';
import { type StoreOfLine, tenantStorage } from '../records/records';
import { writeSignInMethods } from '../records/sign-in-methods';
import { readSetup } from '../records/staff-records';

type Deps = {
  storage: CStorageClient;
  /** The store the line's company stands on, or the refusal its state answers. */
  storeOfLine: StoreOfLine;
  /** The operator's live session, or a 401. */
  operatorSignedIn: (request: FastifyRequest) => Promise<{ id: string; name: string }>;
};

/**
 * The ways a company's people may sign in, as credo's operator sets them: read, and saved over the
 * tag read. In order, as the staff switches' route: the operator's session (401), the code (400 if
 * malformed, 404 if unknown), the line's store (409 while the company moves), then the body (400,
 * the guard that keeps one method on included) and the record. Until the first save a company's
 * methods read as its stored setup left them, code + password on. A save over a tag that has moved
 * is a 409 that holds the methods as they are now; no touch is asked, since the save erases nothing
 * and the same page undoes it, and no session is ended.
 */
export function registerSignInMethodsRoutes(
  app: FastifyInstance,
  { storage, storeOfLine, operatorSignedIn }: Deps,
) {
  /** The company's store and id, by the code the call names. */
  async function companyOf(request: FastifyRequest, code: string) {
    const parsed = clientCodeSchema.safeParse(code);
    if (!parsed.success) throw new HttpError(400, 'Bad request');
    const index = await storage.getRecord(recordKeys.client(parsed.data));
    if (!index) throw new HttpError(404, 'Unknown client');
    const line = storedClientSchema.parse(index.data);
    return { id: line.id, held: tenantStorage(storeOfLine(line, 'act', request.log), line.id) };
  }

  const methodsOf = async (
    held: ReturnType<typeof tenantStorage>,
  ): Promise<ClientSignInMethodsReply> => {
    const read = await readSetup(held, held.tenantId);
    return { methods: read.methods, version: read.methodsVersion };
  };

  app.get<{ Params: { code: string } }>(
    clientSignInMethodsRoute(':code'),
    async (request): Promise<ClientSignInMethodsReply> => {
      await operatorSignedIn(request);
      const { held } = await companyOf(request, request.params.code);
      return await methodsOf(held);
    },
  );

  app.put<{ Params: { code: string } }>(
    clientSignInMethodsRoute(':code'),
    { config: { audit: 'client.signInMethods' } },
    async (request): Promise<ClientSignInMethodsReply> => {
      const operator = await operatorSignedIn(request);
      const { id, held } = await companyOf(request, request.params.code);
      const entry = declare(request, operatorOf(operator), id, id);
      const body = parse(saveClientSignInMethodsRequestSchema, request.body);
      const was = await methodsOf(held);
      const conflict = (current: ClientSignInMethodsReply) =>
        new HttpError(409, 'Conflict', { current });
      if (was.version !== body.version) throw conflict(was);
      const saved = await writeSignInMethods(held, id, body.methods, body.version);
      if (saved === 'moved') throw conflict(await methodsOf(held));
      const now = await methodsOf(held);
      entry.saved(was.methods, now.methods);
      return now;
    },
  );
}
