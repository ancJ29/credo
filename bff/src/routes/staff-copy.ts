import type { FastifyInstance } from 'fastify';
import { staffPeople, versionOf } from '../records/copies';
import { registerCopy } from './copies';
import type { Deps } from './request';

/**
 * The staff copy: the setup and every person in one answer, or "no change" when the version the
 * browser holds is the one the records stand at now, which is worked out from the lists' tags and
 * lists no record. `build` is the BFF's, which a new build moves the version by: a copy kept under
 * an older build is sent again. Until the staff are one list for everybody too, it is sent only to
 * whoever may see them, narrowed to what they may see of a person.
 */
export function registerStaffCopy(
  app: FastifyInstance,
  deps: Pick<Deps, 'forClient' | 'signedIn' | 'mustCan'> & { build: string },
) {
  registerCopy(app, deps, 'staff', async (request, who) => {
    deps.mustCan(who, 'staff.canView');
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
