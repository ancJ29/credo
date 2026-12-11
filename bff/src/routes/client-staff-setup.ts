import {
  type ClientStaffSetupReply,
  clientStaffSetupRoute,
  type CStorageClient,
  saveStaffSetupRequestSchema,
} from '@credo/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { declare, operatorOf } from '../audit';
import { parse } from '../errors';
import { clientOfCode } from '../records/clients';
import type { StoreOfLine, TenantStorage } from '../records/records';
import { peopleInUnits, readSetup } from '../records/staff-records';
import { saveSetup, servedSetup } from '../records/staff-setup';

type Deps = {
  storage: CStorageClient;
  /** The store the line's company stands on, or the refusal its state answers. */
  storeOfLine: StoreOfLine;
  /** The operator's live session, or a 401. */
  operatorSignedIn: (request: FastifyRequest) => Promise<{ id: string; name: string }>;
};

/**
 * A client's staff setup (its departments and positions with what each may do, its own fields and
 * its code's numbering), read and saved by credo's operator in its root's place. In order, as the
 * switches' route: the operator's session (401), the code (400 if malformed, 404 if unknown, 409
 * while the client moves), then the setup as the company is served it, with credo's switches over
 * it, and the working people in each unit as counts, never a person. A read: no entry.
 *
 * The save, in the same order: the body (400), then the root's own steps (`saveSetup`): a moved
 * version a 409 holding the setup now, an own field's key, an id the client never had or a unit
 * someone works in a 400, one write; credo's switches stay as stored. The entry holds the setup
 * stored before and after, on the record `setup` as the root's own save names it; no touch is
 * asked, since the log keeps what was.
 */
export function registerClientStaffSetupRoutes(
  app: FastifyInstance,
  { storage, storeOfLine, operatorSignedIn }: Deps,
) {
  const replyOf = async (
    held: TenantStorage,
    served: ReturnType<typeof servedSetup>,
  ): Promise<ClientStaffSetupReply> => ({ ...served, people: await peopleInUnits(held) });

  app.get<{ Params: { code: string } }>(
    clientStaffSetupRoute(':code'),
    async (request): Promise<ClientStaffSetupReply> => {
      await operatorSignedIn(request);
      const { id, held } = await clientOfCode(
        { storage, storeOfLine },
        request,
        request.params.code,
      );
      return await replyOf(held, servedSetup(await readSetup(held, id)));
    },
  );

  app.put<{ Params: { code: string } }>(
    clientStaffSetupRoute(':code'),
    { config: { audit: 'client.staffSetup' } },
    async (request): Promise<ClientStaffSetupReply> => {
      const operator = await operatorSignedIn(request);
      const { id, held } = await clientOfCode(
        { storage, storeOfLine },
        request,
        request.params.code,
      );
      const entry = declare(request, operatorOf(operator), 'setup', id);
      const body = parse(saveStaffSetupRequestSchema, request.body);
      const { before, after, served } = await saveSetup(held, body);
      entry.saved(before, after);
      return await replyOf(held, served);
    },
  );
}
