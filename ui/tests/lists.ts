import type { CustomerDoc, ProductDoc } from '@credo/shared';
import { expect } from 'vitest';
import type { Api } from '../src/api';

type Lists = Pick<Api, 'customersCopy' | 'productsCopy'>;
type DocOf = { customers: CustomerDoc; products: ProductDoc };

/** A list as the back end holds it now, each record with its version: read past the page's own copy. */
export async function docsIn<K extends keyof DocOf>(api: Lists, kind: K): Promise<DocOf[K][]> {
  const read = await (kind === 'customers' ? api.customersCopy('') : api.productsCopy(''));
  // asked with no version held, a copy is answered whole
  return (read as unknown as { data: { records: DocOf[K][] } }).data.records;
}

/** One record of a list as the back end holds it now; a list that lacks it fails. */
export async function docIn<K extends keyof DocOf>(api: Lists, kind: K, id: string) {
  const found = (await docsIn(api, kind)).find(({ record }) => record.id === id);
  expect(found).toBeDefined();
  return found!;
}

/** A list's records alone, in the order kept. */
export async function recordsIn<K extends keyof DocOf>(
  api: Lists,
  kind: K,
): Promise<DocOf[K]['record'][]> {
  return (await docsIn(api, kind)).map(({ record }) => record);
}
