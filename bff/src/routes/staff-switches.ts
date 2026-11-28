import {
  clientCodeSchema,
  type CStorageClient,
  clientStaffSwitchesRoute,
  recordKeys,
  saveStaffSwitchesRequestSchema,
  type StaffSwitchesReply,
  staffSwitchesOf,
  storedClientSchema,
} from '@credo/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { declare, operatorOf } from '../audit';
import { HttpError, parse } from '../errors';
import { type StoreOfLine, tenantStorage } from '../records/records';
import { readSetup, writeStaffSwitches } from '../records/staff-records';

type Deps = {
  storage: CStorageClient;
  /** The store the line's company stands on, or the refusal its state answers. */
  storeOfLine: StoreOfLine;
  /** The operator's live session, or a 401. */
  operatorSignedIn: (request: FastifyRequest) => Promise<{ id: string; name: string }>;
};

/**
 * What credo's operator switches on for a company's people: read, and saved over the tag read. In
 * order, as the root password's route: the operator's session (401), the code (400 if malformed,
 * 404 if unknown), then the body (400) and the record. Until the first save a company's switches
 * read as its setup left them. A save over a tag that has moved is a 409 that holds the switches as
 * they are now; no touch is asked, since the save erases nothing and the same page undoes it.
 */
export function registerStaffSwitchesRoutes(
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

  const switchesOf = async (
    held: ReturnType<typeof tenantStorage>,
  ): Promise<StaffSwitchesReply> => {
    const read = await readSetup(held, held.tenantId);
    return { switches: staffSwitchesOf(null, read.setup), version: read.switchesVersion };
  };

  app.get<{ Params: { code: string } }>(
    clientStaffSwitchesRoute(':code'),
    async (request): Promise<StaffSwitchesReply> => {
      await operatorSignedIn(request);
      const { held } = await companyOf(request, request.params.code);
      return await switchesOf(held);
    },
  );

  app.put<{ Params: { code: string } }>(
    clientStaffSwitchesRoute(':code'),
    { config: { audit: 'client.staffSwitches' } },
    async (request): Promise<StaffSwitchesReply> => {
      const operator = await operatorSignedIn(request);
      const { id, held } = await companyOf(request, request.params.code);
      const entry = declare(request, operatorOf(operator), id, id);
      const body = parse(saveStaffSwitchesRequestSchema, request.body);
      const was = await switchesOf(held);
      const conflict = (current: StaffSwitchesReply) => new HttpError(409, 'Conflict', { current });
      if (was.version !== body.version) throw conflict(was);
      const saved = await writeStaffSwitches(held, id, body.switches, body.version);
      if (saved === 'moved') throw conflict(await switchesOf(held));
      const now = await switchesOf(held);
      entry.saved(was.switches, now.switches);
      return now;
    },
  );
}
