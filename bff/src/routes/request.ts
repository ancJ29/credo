import type { PermissionId } from '@credo/shared';
import type { FastifyRequest } from 'fastify';
import { z } from 'zod';
import { daySchema } from '@credo/shared';
import { HttpError } from '../errors';
import type { readSetup } from '../records/staff-records';

/** Who is calling, with the setup the check read when it had to (never for the root). */
export type Who = {
  /** The person's name, or the root's sign-in name. */
  name: string;
  root: boolean;
  permissions: Record<PermissionId, boolean>;
  /** The person's id; none for the root. */
  employeeId?: string | null;
  setup?: Awaited<ReturnType<typeof readSetup>>;
};

export type Deps = {
  now: () => number;
  forClient: { onRequest: (request: FastifyRequest) => Promise<void> };
  signedIn: (request: FastifyRequest) => Promise<Who>;
  mustBeRoot: (who: Who) => void;
  mustCan: (who: Who, id: PermissionId) => void;
};

/** A route's path parameters as the URL carries them, unchecked: each is a string. */
export const paramsOf = (request: FastifyRequest) => request.params as Record<string, string>;

/** A route's `:id` that is no id names no record. */
export function idOf(request: FastifyRequest) {
  const id = z.uuid().safeParse(paramsOf(request).id);
  if (!id.success) throw new HttpError(404, 'Not found');
  return id.data;
}

/** A route's `:day` and `:id` that are no real day and no id name no record. */
export function dayAndIdOf(request: FastifyRequest) {
  const { day, id } = paramsOf(request);
  if (!daySchema.safeParse(day).success || !z.uuid().safeParse(id).success) {
    throw new HttpError(404, 'Not found');
  }
  return { day, id };
}
