import { copyQuerySchema, copyRoute } from '@credo/shared';
import type { FastifyInstance } from 'fastify';
import { parse } from '../errors';
import { staffPeople, versionOf } from '../records/copies';
import type { Deps } from './staff';

/**
 * The staff copy: the setup and every person in one answer, or "no change" when the version the
 * browser holds is the one the records stand at now, which is worked out from the lists' tags and
 * lists no record. `build` is the BFF's, which a new build moves the version by: a copy kept under
 * an older build is sent again.
 */
export function registerStaffCopy(
  app: FastifyInstance,
  deps: Pick<Deps, 'forClient' | 'signedIn' | 'mustCan'> & { build: string },
) {
  const { forClient, signedIn, mustCan, build } = deps;

  app.get(copyRoute('staff'), forClient, async (request) => {
    const who = await signedIn(request);
    mustCan(who, 'staff.canView');
    const { version: held } = parse(copyQuerySchema, request.query);
    const { version, setup } = await versionOf(request.storage, who, build, who.setup);
    if (held === version) return { changed: false, version };
    return {
      changed: true,
      version,
      data: { setup: setup.setup, people: await staffPeople(request.storage) },
    };
  });
}
