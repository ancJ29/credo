import {
  clientCodeSchema,
  type CStorageClient,
  recordKeys,
  storedClientSchema,
} from '@credo/shared';
import type { FastifyRequest } from 'fastify';
import { HttpError } from '../errors';
import { type StoreOfLine, tenantStorage } from '../records/records';

/**
 * The client an operator's call names by its code: the code parsed (400 if malformed), its index
 * read (404 if unknown) and its store for an act (409 while it moves). Gives the company's id and
 * the store that holds its records.
 */
export async function clientOfCode(
  { storage, storeOfLine }: { storage: CStorageClient; storeOfLine: StoreOfLine },
  request: FastifyRequest,
  code: string,
) {
  const parsed = clientCodeSchema.safeParse(code);
  if (!parsed.success) throw new HttpError(400, 'Bad request');
  const index = await storage.getRecord(recordKeys.client(parsed.data));
  if (!index) throw new HttpError(404, 'Unknown client');
  const line = storedClientSchema.parse(index.data);
  return { id: line.id, held: tenantStorage(storeOfLine(line, 'act', request.log), line.id) };
}
