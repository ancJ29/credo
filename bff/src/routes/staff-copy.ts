import type { FastifyInstance } from 'fastify';
import { staffPeople, versionOf } from '../records/copies';
import { registerCopy } from './copies';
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
  registerCopy(app, deps, 'staff', 'staff.canView', async (request, who) => {
    const { version, setup } = await versionOf(request.storage, who, deps.build, who.setup);
    return {
      version,
      data: async () => ({
        setup: setup.setup,
        people: await staffPeople(request.storage, {
          setup: setup.setup,
          sees: who.permissions['staff.canSeePersonal'],
        }),
      }),
    };
  });
}
