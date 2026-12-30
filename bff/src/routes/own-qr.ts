import {
  type IssueQrReply,
  issueOwnQrRequestSchema,
  OWN_QR_OFF,
  ROOT_NAME,
  type SessionReplyBody,
  sha256Hex,
  signInRoutes,
  staffConfig,
} from '@credo/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { constantTimeEqual } from '../calling/constant-time';
import { HttpError, parse, unauthorized } from '../errors';
import { entryOf, guarded, rootOnly, whoOf } from '../guard';
import { readOwnerPerson } from '../records/owner';
import type { waitKeyFrom } from '../records/sign-in-wait';
import { readQr, readRootSignIn, readSetup, spendQr } from '../records/staff-records';
import { mustKnowPassword } from './current-password';
import type { SignInDeps } from './sign-in';
import { writeOneTime } from './staff-sign-ins';

/** The root's own one-time sign-in, only while the company has the QR switch on, the current password
 * asked: a shop's computer often stays signed in as the owner. The code sits under the company's id, as
 * the root's passkeys do, with a person or without one, and keeps the generation of the root's record. */
export function registerOwnQrRoute(
  app: FastifyInstance,
  { now, waitKey }: { now: () => number; waitKey: ReturnType<typeof waitKeyFrom> },
) {
  app.post(
    signInRoutes.ownQr,
    guarded(rootOnly, { audit: 'employee.qr', target: 'self' }),
    async (request): Promise<IssueQrReply> => {
      const who = whoOf(request);
      const entry = entryOf(request);
      const body = parse(issueOwnQrRequestSchema, request.body);
      if (!staffConfig((await readSetup(request.storage)).setup).fields.qr) {
        throw new HttpError(403, 'Forbidden', { details: OWN_QR_OFF });
      }
      await mustKnowPassword(request, who, body.current, { waitKey, now });
      const { generation } = who.signIn.user;
      const issued = await writeOneTime(request, {
        id: request.tenantId,
        now,
        invite: false,
        generation,
        current: () => Promise.resolve(generation),
      });
      // The act alone: neither the password nor the secret is in the memo.
      entry.saved(null, null);
      return issued;
    },
  );
}

/** A phone opening the root's own code, whose id is the company's: the root's account, with a person or
 * without one. No invitation opens here, and the code opens only while the root's record holds the
 * generation it was made at. Every refusal the same 401. */
export async function openRootQr(
  request: FastifyRequest,
  device: string,
  body: { id: string; secret: string },
  { now, viewOf, signInAs }: Pick<SignInDeps, 'now' | 'viewOf' | 'signInAs'>,
): Promise<SessionReplyBody> {
  const { storage } = request;
  const held = await readQr(storage, body.id);
  const opened = held ? await sha256Hex(body.secret) : '';
  if (
    !held ||
    held.qr.invite ||
    held.qr.expiresAt <= now() ||
    !constantTimeEqual(Buffer.from(held.qr.hash), Buffer.from(opened))
  ) {
    throw unauthorized();
  }
  const setup = await readSetup(storage);
  if (!staffConfig(setup.setup).fields.qr) throw unauthorized();
  const found = await readRootSignIn(storage);
  if (!found || held.qr.generation !== found.user.generation) throw unauthorized();
  const person = await readOwnerPerson(storage, found.user.employeeId);
  // The root's record always names someone: its person, or the root alone.
  const view = (await viewOf(storage, ROOT_NAME, found.user, {
    setup,
    ...(person && { person }),
  }))!;
  if ((await spendQr(storage, body.id, held.tag)) === 'moved') throw unauthorized();
  return await signInAs(request, device, {
    name: ROOT_NAME,
    generation: found.user.generation,
    view,
  });
}
