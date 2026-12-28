import {
  type CStorageClient,
  normalisePhone,
  type OwnerPhoneReply,
  ownerPhoneRequestSchema,
  ROUTES,
} from '@credo/shared';
import type { FastifyInstance } from 'fastify';
import { guarded, operatorOnly } from '../guard';
import { parse } from '../errors';
import { companiesOfPhone } from '../records/owner-phone';

type Deps = {
  storage: CStorageClient;
  /** The client over a box the back end holds, or none. */
  boxStorage: (box: string) => CStorageClient | undefined;
};

/** The operator asks which companies a phone already opens, before one is added. A POST, so the
 * number is in the body and never in an address or a log line; the answer is not kept. */
export function registerOwnerPhoneRoutes(app: FastifyInstance, { storage, boxStorage }: Deps) {
  app.post(
    ROUTES.operatorOwnerPhone,
    guarded(operatorOnly, { exempt: 'a question changes no client’s data: it reads and answers' }),
    async (request, reply): Promise<OwnerPhoneReply> => {
      const { phone } = parse(ownerPhoneRequestSchema, request.body);
      const found = await companiesOfPhone(storage, boxStorage, normalisePhone(phone), (company) =>
        request.log.warn({ company }, 'a company’s owner phone could not be read'),
      );
      return reply.header('cache-control', 'no-store').send(found);
    },
  );
}
