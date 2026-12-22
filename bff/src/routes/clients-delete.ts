import {
  type ConfirmAct,
  type Confirmation,
  clientCodeSchema,
  clientDeleteRoute,
  type DeleteClientReply,
  deleteClientRequestSchema,
  recordKeys,
  storedClientDeletionSchema,
  storedClientSchema,
} from '@credo/shared';
import type { FastifyInstance } from 'fastify';
import { declare, operatorOf } from '../audit';
import { guarded, operatorOn, operatorOnly } from '../guard';
import { deleteClient, ROOT_NAME } from '../records/clients';
import { HttpError, parse } from '../errors';
import { tenantStorage } from '../records/records';
import type { OperatorDeps } from './client-setting';

type Deps = OperatorDeps & {
  now: () => number;
  /** The fresh touch for an act, or a 403. */
  confirmed: (
    operator: { id: string },
    act: ConfirmAct,
    confirm: Confirmation,
    on?: string,
  ) => Promise<void>;
};

/**
 * An operator deletes a client whole, with a fresh touch of their own passkey. Every check comes
 * before any write, in the order the root password's route keeps: the operator's session (401), the
 * code (400 if malformed), the index, the box (503 if this back end does not hold the one it names),
 * the body (400), the company's root sign-in on that box (409 if there is none: a wrong line), the
 * touch (403). With an index, the body, the root and the touch come next; with none, the
 * deletion record is read, and with none of that either the answer is 404 (so a malformed body on
 * an unknown code is a 404, nothing written). Then `deleteClient` writes, only over the index and the deletion record as they were read (409 if
 * either moved). A press after the index is gone resumes a deletion in progress on the session
 * alone: the touch was given to begin it, and any live operator may continue it. The answer says
 * how many records are left; zero is done.
 */
export function registerDeleteClientRoutes(
  app: FastifyInstance,
  { storage, storeOfLine, now, confirmed }: Deps,
) {
  app.delete<{ Params: { code: string } }>(
    clientDeleteRoute(':code'),
    guarded(operatorOnly, { audit: 'client.delete' }),
    async (request): Promise<DeleteClientReply> => {
      const operator = operatorOn(request);
      const code = clientCodeSchema.safeParse(request.params.code);
      if (!code.success) throw new HttpError(400, 'Bad request');
      const held = await storage.getRecord(recordKeys.client(code.data));
      const index = held ? { ...storedClientSchema.parse(held.data), tag: held.tag } : null;
      // From here the client is known, so a refusal of the body or the touch is on its record. A
      // press after the index is gone resumes the deletion: its client is the deletion record's, and
      // with no record either the press is a 404 that enters nothing.
      const resuming = index ? null : await storage.getRecord(recordKeys.clientDeletion(code.data));
      const id =
        index?.id ?? (resuming ? storedClientDeletionSchema.parse(resuming.data).id : null);
      const entry = id ? declare(request, operatorOf(operator), id, id) : null;
      if (!entry) request.audit = []; // declared on purpose: no client to name
      // A resumed deletion has no line: the box is the deletion record's.
      const onBox = storeOfLine(
        index ?? {
          box: resuming ? storedClientDeletionSchema.parse(resuming.data).box : undefined,
        },
        'act',
        request.log,
      );
      if (index) {
        const body = parse(deleteClientRequestSchema, request.body);
        // A line naming a box that holds no root sign-in of the company is a wrong line: a delete
        // would sweep nothing and remove the line. The root's record, because every company has it
        // from its making, whatever release made it: `writeClient` writes it before the index, no
        // release renames it, a move copies it, and nothing removes it. Not the settings, which
        // an older company keeps under other keys, and not any record: a sign-in try leaves a wait
        // record on the box the line names. Nothing is written, the touch included.
        const root = await tenantStorage(onBox, index.id).getRecord(
          recordKeys.tenant(index.id).user(ROOT_NAME),
        );
        if (!root) throw new HttpError(409, 'The client’s records are not on its box');
        await confirmed(operator, 'delete-client', body.confirm, request.params.code);
      }
      const done = await deleteClient(storage, {
        code: code.data,
        index,
        by: operator.id,
        now,
        box: onBox,
      });
      if (done === 'unknown') throw new HttpError(404, 'Unknown client');
      if (done === 'busy' || done === 'moved') throw new HttpError(409, 'The client changed');
      entry?.saved({ code: code.data }, null);
      return done;
    },
  );
}
