import {
  type ClientFlowReply,
  clientFlowRoute,
  clientPressesRoute,
  countedPresses,
  flowOfLine,
  ROUTES,
  saveClientFlowRequestSchema,
  saveClientPressesRequestSchema,
  savePressesRequestSchema,
  stepsOf,
  withKeptPeople,
} from '@credo/shared';
import type { FastifyInstance } from 'fastify';
import { conflict, forbidden, HttpError, parse } from '../errors';
import { entryOf, guarded, rootOnly } from '../guard';
import { readLineHeld, writeLine } from '../records/flow';
import { readPresses, writePresses } from '../records/presses';
import type { TenantStorage } from '../records/records';
import { groupIsShown } from '../records/settings-shown';
import { type OperatorDeps, registerClientSetting } from './client-setting';

/** The line of steps of a company, as credo's operator sets it. Until the first save a company runs
 * the default, which the route reads whole so that it can be edited. A line the check
 * refuses is a 400 naming why, and the last good one stays; one already held that the check refuses is read as
 * it is, with its problem, and can be saved over. */
export const registerFlowRoutes = (app: FastifyInstance, deps: OperatorDeps) =>
  registerClientSetting(app, deps, {
    route: clientFlowRoute,
    audit: 'client.flow',
    body: saveClientFlowRequestSchema,
    read: async (held): Promise<ClientFlowReply> => await readLineHeld(held),
    write: (held, body) => writeLine(held, body.line, body.version),
    kept: (reply) => reply.line,
  });

/** The same line as the company's root reads and saves it, on the page "Statuses and rules": the
 * root's alone and only while credo shows the section, by the same steps and refusals as the operator's (the body, then the version, a 409
 * holding the config now) and an act of its own in the log. The operator's door and this one write
 * the one part over its version, so whoever saves second meets a 409. */
export function registerFlowSetupRoutes(app: FastifyInstance) {
  app.get(ROUTES.flowSetup, guarded(rootOnly), async (request) => {
    return await readLineHeld(request.storage);
  });

  app.put(
    ROUTES.flowSetup,
    guarded(rootOnly, { audit: 'flow.setup', target: 'setup' }),
    async (request) => {
      const entry = entryOf(request);
      // The statuses and rules are the section "Statuses and rules": refused while credo does not show it.
      if (!(await groupIsShown(request.storage, 'flow'))) throw forbidden();
      const body = parse(saveClientFlowRequestSchema, request.body);
      const was = await readLineHeld(request.storage);
      if (was.version !== body.version) throw conflict(was);
      if ((await writeLine(request.storage, body.line, body.version)) === 'moved') {
        throw conflict(await readLineHeld(request.storage));
      }
      const now = await readLineHeld(request.storage);
      entry.saved(was.line, now.line);
      return now;
    },
  );
}

/** A list may be saved on a step the company's statuses hold, or on one that had a list already (a status
 * taken off since keeps it): any other key is a 400. */
async function refuseUnknownStep(storage: TenantStorage, presses: object, was: object) {
  const steps = stepsOf(flowOfLine((await readLineHeld(storage)).line));
  const unknown = Object.keys(presses).find(
    (step) => !steps.has(step) && !Object.hasOwn(was, step),
  );
  if (unknown !== undefined) {
    throw new HttpError(400, 'Bad request', { details: `${unknown}: a step of the company` });
  }
}

/** The same lists as credo's operator reads and saves them, to prepare a group's default: by departments,
 * the people as counts, so that no person's id goes out or comes in, and a save keeps the people stored.
 * Over the version, with the same refusal of a step, and an act of its own in the log, which holds what
 * the operator is answered. */
export const registerClientPressesRoutes = (app: FastifyInstance, deps: OperatorDeps) =>
  registerClientSetting(app, deps, {
    route: clientPressesRoute,
    audit: 'client.presses',
    body: saveClientPressesRequestSchema,
    read: async (held) => {
      const { presses, version } = await readPresses(held);
      return { presses: countedPresses(presses), version };
    },
    write: async (held, body) => {
      const stored = (await readPresses(held)).presses;
      await refuseUnknownStep(held, body.presses, stored);
      return await writePresses(held, withKeptPeople(body.presses, stored), body.version);
    },
    kept: (reply) => reply.presses,
  });

/** Who presses each step, as the company's root reads and saves it: the root's alone and only while credo
 * shows the section "Statuses and rules", over the version (a 409 holding the lists now) and an act of its
 * own in the log. A step the company's statuses do not hold is a 400, unless its list was stored already
 * (a status taken off since keeps its list). */
export function registerPressesRoutes(app: FastifyInstance) {
  app.get(ROUTES.flowPresses, guarded(rootOnly), async (request) => {
    if (!(await groupIsShown(request.storage, 'flow'))) throw forbidden();
    return await readPresses(request.storage);
  });

  app.put(
    ROUTES.flowPresses,
    guarded(rootOnly, { audit: 'flow.presses', target: 'setup' }),
    async (request) => {
      const entry = entryOf(request);
      if (!(await groupIsShown(request.storage, 'flow'))) throw forbidden();
      const body = parse(savePressesRequestSchema, request.body);
      const was = await readPresses(request.storage);
      if (was.version !== body.version) throw conflict(was);
      await refuseUnknownStep(request.storage, body.presses, was.presses);
      if ((await writePresses(request.storage, body.presses, body.version)) === 'moved') {
        throw conflict(await readPresses(request.storage));
      }
      const now = await readPresses(request.storage);
      entry.saved(was.presses, now.presses);
      return now;
    },
  );
}
