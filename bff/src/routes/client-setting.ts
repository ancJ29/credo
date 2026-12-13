import type { ActionId, CStorageClient } from '@credo/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { z } from 'zod';
import { declare, operatorOf } from '../audit';
import { HttpError, parse } from '../errors';
import { clientOfCode } from '../records/clients';
import type { StoreOfLine, TenantStorage } from '../records/records';

/** What the operator's routes that open a company's records are handed. */
export type OperatorDeps = {
  storage: CStorageClient;
  /** The store the line's company stands on, or the refusal its state answers. */
  storeOfLine: StoreOfLine;
  /** The operator's live session, or a 401. */
  operatorSignedIn: (request: FastifyRequest) => Promise<{ id: string; name: string }>;
};

/** One thing the operator sets for a company: its address, its action in the log, the body's shape,
 * how the record is read and written, and what the log keeps of the change. */
type Setting<Reply extends { version: string | null }, Body extends { version: string | null }> = {
  route: (code: string) => string;
  audit: ActionId;
  body: z.ZodType<Body>;
  read: (held: TenantStorage) => Promise<Reply>;
  write: (held: TenantStorage, body: Body) => Promise<'saved' | 'moved'>;
  /** What an entry of the log holds of the reply, before and after. */
  kept: (reply: Reply) => unknown;
};

/**
 * One thing credo's operator sets for a company, read and saved over the tag read, as every such
 * setting has it. In order: the operator's session (401), the code (400 if malformed, 404 if
 * unknown, 409 while the company moves), then the body (400) and the record. A save over a tag
 * that has moved is a 409 that holds the record as it is now; no touch is asked, since the save
 * erases nothing and the same page undoes it.
 */
export function registerClientSetting<
  Reply extends { version: string | null },
  Body extends { version: string | null },
>(
  app: FastifyInstance,
  { storage, storeOfLine, operatorSignedIn }: OperatorDeps,
  setting: Setting<Reply, Body>,
) {
  const companyOf = (request: FastifyRequest, code: string) =>
    clientOfCode({ storage, storeOfLine }, request, code);

  app.get<{ Params: { code: string } }>(setting.route(':code'), async (request) => {
    await operatorSignedIn(request);
    const { held } = await companyOf(request, request.params.code);
    return await setting.read(held);
  });

  app.put<{ Params: { code: string } }>(
    setting.route(':code'),
    { config: { audit: setting.audit } },
    async (request) => {
      const operator = await operatorSignedIn(request);
      const { id, held } = await companyOf(request, request.params.code);
      const entry = declare(request, operatorOf(operator), id, id);
      const body = parse(setting.body, request.body);
      const was = await setting.read(held);
      const conflict = (current: Reply) => new HttpError(409, 'Conflict', { current });
      if (was.version !== body.version) throw conflict(was);
      if ((await setting.write(held, body)) === 'moved') throw conflict(await setting.read(held));
      const now = await setting.read(held);
      entry.saved(setting.kept(was), setting.kept(now));
      return now;
    },
  );
}
