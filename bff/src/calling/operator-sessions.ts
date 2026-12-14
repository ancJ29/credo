import {
  AUTH_HEADER,
  type CStorageClient,
  DEVICE_HEADER,
  NO_RENEW_QUERY,
  recordKeys,
} from '@credo/shared';
import type { FastifyRequest } from 'fastify';
import { unauthorized } from '../errors';
import { readAccount, readRoster } from '../records/operators';
import { createSessions, OPERATOR_SESSION } from './sessions';

const [renewKey, renewValue] = NO_RENEW_QUERY.split('=');

/** The operator's sessions, and the one check every operator route runs before it is read: who the
 * handle names. They are made once by the app, since the guard asks it before any route does. */
export function createOperatorSessions({
  storage,
  now,
}: {
  storage: CStorageClient;
  now: () => number;
}) {
  const sessions = createSessions({
    storage,
    now,
    keyOf: recordKeys.operatorSession,
    sliding: OPERATOR_SESSION,
  });

  /** Who the handle names: the session (used from the device it was issued to; from another or from none it
   * is ended), an active line in the roster and an account of the generation the session was issued under. A
   * read marked as no use renews nothing. Anything less is a 401; a store that cannot answer throws, and
   * answers 503. */
  async function operatorSignedIn(request: FastifyRequest) {
    const handle = request.headers[AUTH_HEADER];
    const query = request.query as Record<string, unknown>;
    const session =
      typeof handle === 'string'
        ? await sessions.resolve(handle, request.headers[DEVICE_HEADER], {
            renew: query[renewKey] !== renewValue,
          })
        : null;
    if (!session) throw unauthorized();
    const line = (await readRoster(storage)).roster.operators.find(
      (operator) => operator.id === session.user && operator.state === 'active',
    );
    const held = line ? await readAccount(storage, line.id) : null;
    if (!line || !held || String(held.account.generation) !== session.generation)
      throw unauthorized();
    return {
      id: line.id,
      name: line.name,
      account: held.account,
      passkey: session.passkey ?? null,
    };
  }

  return { sessions, operatorSignedIn };
}

/** Who an operator's call is: the id, the name, the account and the passkey that signed the session in. */
export type OperatorOn = Awaited<
  ReturnType<ReturnType<typeof createOperatorSessions>['operatorSignedIn']>
>;
