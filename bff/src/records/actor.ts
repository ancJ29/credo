import type { Employee } from '@credo/shared';
import type { FastifyRequest } from 'fastify';
import { unauthorized } from '../errors';
import { whoOf } from '../guard';
import type { Who } from '../routes/request';
import { readEmployee } from './staff-list';

/** Who pressed, as a record names a person: the id and code are none for the root, who has no record. */
export type Actor = { id: string | null; code: string | null; name: string };

/** Who pressed as the session says, or as the person's own record says where it was read (`actorOf`). */
export const actorFrom = (who: Who, person?: Employee | null): Actor =>
  person
    ? { id: person.id, code: person.code, name: person.name }
    : { id: who.employeeId ?? null, code: who.code ?? null, name: who.name };

/** Who is pressing, from the person's record read now: a person whose record has gone since the sign-in
 * is a 401 and writes nothing (the root alone has no record), so a press is never signed with the root's
 * shape and another's name. */
export async function actorOf(request: FastifyRequest): Promise<Actor> {
  const who = whoOf(request);
  const person = who.employeeId ? await readEmployee(request.storage, who.employeeId) : null;
  if (who.employeeId && !person) throw unauthorized();
  return actorFrom(who, person);
}
