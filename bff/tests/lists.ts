import { copyRoute, customersCopySchema, productsCopySchema } from '@credo/shared';
import { expect } from 'vitest';
import { CUSTOMER_LIST, PRODUCT_LIST } from '../src/records/lists';
import { type RecordStore, tenantStorage } from '../src/records/records';
import { change } from '../src/records/whole';

const KINDS = {
  customers: { list: CUSTOMER_LIST, schema: customersCopySchema },
  products: { list: PRODUCT_LIST, schema: productsCopySchema },
};
type Kind = keyof typeof KINDS;

/** A record put straight into a company's list, as another person's save leaves it: in the place of the
 * one of its id, or after the last. Answers it with the version it then holds. */
export async function putInList(
  store: RecordStore,
  tenantId: string,
  kind: Kind,
  record: { id: string; code: string } & Record<string, unknown>,
) {
  const asking = { storage: tenantStorage(store, tenantId), log: { info: () => undefined } };
  const list = KINDS[kind].list as typeof CUSTOMER_LIST;
  const done = await change(asking, list, () => ({ put: [record as never], answer: null }));
  return done.put[0];
}

type Call = { get: (url: string) => Promise<{ statusCode: number; json: () => unknown }> };

/** A list as its copy is sent to a call: its records in the order kept, each with its version. */
export async function docsIn(call: Call, kind: Kind) {
  const reply = await call.get(copyRoute(kind));
  expect(reply.statusCode).toBe(200);
  const answer = KINDS[kind].schema.parse(reply.json());
  if (!answer.changed) throw new Error('a call with no version is answered whole');
  return answer.data.records;
}

/** One record of a list as its copy is sent to a call; a list that lacks it fails. */
export async function docIn(call: Call, kind: Kind, id: string) {
  const found = (await docsIn(call, kind)).find(({ record }) => record.id === id);
  expect(found).toBeDefined();
  return found!;
}
