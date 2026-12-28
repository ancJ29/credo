import {
  type BoxesReply,
  type ClientListReply,
  clientLinkPath,
  type CreateClientReply,
  createClientRequestSchema,
  type CStorageClient,
  HOME_BOX,
  normalisePhone,
  readCompanyFile,
  ROUTES,
  type ServicesReply,
} from '@credo/shared';
import type { FastifyInstance } from 'fastify';
import { declare, operatorOf } from '../audit';
import { guarded, operatorOn, operatorOnly } from '../guard';
import { HttpError, parse } from '../errors';
import {
  companiesByBox,
  createClient,
  listClients,
  ROOT_NAME,
  STARTING_COMPANY,
} from '../records/clients';
import type { OperatorDeps } from './client-setting';

type Deps = Pick<OperatorDeps, 'storage'> & {
  /** The other boxes, each by name. */
  boxes: Record<string, CStorageClient>;
  /** The client over a box the back end holds, or none. */
  boxStorage: (box: string) => CStorageClient | undefined;
  now: () => number;
  /** The commit this BFF was built from. */
  build: string;
};

/** The operator's console over every company: the list and the add, the services' builds, and the
 * boxes the companies stand on. What an operator does to one company is in the files beside this. */
export function registerClientRoutes(
  app: FastifyInstance,
  { storage, boxes, boxStorage, now, build }: Deps,
) {
  app.get(ROUTES.operatorClients, guarded(operatorOnly), async (): Promise<ClientListReply> => {
    return { clients: await listClients(storage) };
  });

  app.get(
    ROUTES.operatorServices,
    guarded(operatorOnly),
    async (request, reply): Promise<ServicesReply> => {
      const began = performance.now();
      const { buildVersion } = await storage.health();
      const ms = Math.round(performance.now() - began);
      return reply
        .header('cache-control', 'no-store')
        .send({ build, storage: { build: buildVersion, ms } });
    },
  );

  /** Every box the back end holds, the home box first: its companies by the lines on the home box,
   * and its free disk from its own status. A box that does not answer is shown with no disk, and
   * the others still are. */
  app.get(
    ROUTES.operatorBoxes,
    guarded(operatorOnly),
    async (request, reply): Promise<BoxesReply> => {
      const counts = await companiesByBox(storage);
      const held = [[HOME_BOX, storage] as const, ...Object.entries(boxes).sort()];
      const listed = await Promise.all(
        held.map(async ([name, store]) => {
          const read = await store.status().catch(() => null);
          if (!read) request.log.warn({ box: name }, 'a box did not answer its status');
          return { name, companies: counts.get(name) ?? 0, freeBytes: read?.freeBytes ?? null };
        }),
      );
      return reply.header('cache-control', 'no-store').send({ boxes: listed });
    },
  );

  app.post(
    ROUTES.operatorClients,
    guarded(operatorOnly, { audit: 'client.create' }),
    async (request, reply): Promise<CreateClientReply> => {
      const operator = operatorOn(request);
      const body = parse(createClientRequestSchema, request.body);
      const box = body.box ?? HOME_BOX;
      const held = boxStorage(box);
      if (!held) throw new HttpError(400, 'Bad request', { details: 'box' });
      // The page read the file already; it is read again here, and one refused makes nothing.
      const read = body.file === undefined ? null : readCompanyFile(body.file);
      if (read?.kind === 'refused') throw new HttpError(400, 'Bad request', { details: 'file' });
      // The owner's sign-in name, kept as digits and as her own number, as an approval keeps it.
      const ownerPhone =
        body.ownerPhone === undefined ? undefined : normalisePhone(body.ownerPhone);
      const made = await createClient(storage, {
        code: body.code,
        name: body.name,
        madeAt: now(),
        box: { name: box, storage: held },
        ...STARTING_COMPANY,
        ...(ownerPhone === undefined ? {} : { ownerPhone }),
        owner: {
          name: body.ownerName,
          ...(ownerPhone === undefined ? {} : { phone: ownerPhone }),
        },
        ...(read ? { file: read.company } : {}),
      });
      if (made === 'taken') throw new HttpError(409, 'That code is taken');
      // The client has no id until it is made, so a refusal before has no client to name.
      declare(request, operatorOf(operator), made.id, made.id).saved(null, {
        code: body.code,
        name: body.name,
      });
      return reply.status(201).send({
        link: clientLinkPath(body.code),
        rootName: ROOT_NAME,
        password: made.password,
      });
    },
  );
}
