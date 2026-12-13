import {
  ATTEMPTS,
  CStorageError,
  type CStorageClient,
  recordKeys,
  type StoredClient,
} from '@credo/shared';
import type { z } from 'zod';

/** The record calls of a storage client: what the record helpers and the sessions need, and
 * what both the whole client and a company's client offer. */
export type RecordStore = Pick<
  CStorageClient,
  'getRecord' | 'listRecords' | 'tags' | 'putRecord' | 'removeRecord'
>;

/** The one answer to which store a line's company stands on (`buildApp` makes it): the store, or
 * the refusal the line's state gives the caller, a company's own call or an act on the company. */
export type StoreOfLine = (
  line: Pick<StoredClient, 'box' | 'move'>,
  caller: 'company' | 'act',
  log: { error: (fields: object, message: string) => void },
) => CStorageClient;

/** A company's client: the record calls, each refusing a key outside the company, and the company's
 * id. The whole client has no `tenantId`, so handing it where this is typed is a type error. */
export type TenantStorage = RecordStore & { readonly tenantId: string };

/** The client for one company over a store: every key, and every list's prefix, must start with the
 * company's own prefix (its trailing dot included, so one id that begins another's cannot pass),
 * or the call is a fault of the back end thrown before anything is sent. The message names the
 * call and never the key, which may hold a sign-in name; it is a plain `Error`, so `replyFor`
 * answers 500, never the 503 a `CStorageError` would. */
export function tenantStorage(store: RecordStore, tenantId: string): TenantStorage {
  const own = recordKeys.tenant(tenantId).all;
  const within = (key: string, call: string) => {
    if (!key.startsWith(own)) throw new Error(`${call} outside the company's records`);
  };
  return {
    tenantId,
    getRecord(key) {
      within(key, 'GET a record');
      return store.getRecord(key);
    },
    listRecords(prefix, after) {
      within(prefix, 'GET a list');
      return store.listRecords(prefix, after);
    },
    tags(names) {
      for (const name of names) within(name, 'GET a tag');
      return store.tags(names);
    },
    putRecord(key, data, ifTag) {
      within(key, 'POST a record');
      return store.putRecord(key, data, ifTag);
    },
    removeRecord(key, ifTag) {
      within(key, 'DELETE a record');
      return store.removeRecord(key, ifTag);
    },
  };
}

/** A record read under its schema; one that does not parse is a fault naming its kind. */
export function parsed<T>(schema: z.ZodType<T>, kind: string, stored: { data: unknown }) {
  const result = schema.safeParse(stored.data);
  if (!result.success) throw new Error(`${kind} record does not parse`);
  return result.data;
}

type StoredEntry = Awaited<ReturnType<RecordStore['listRecords']>>['records'][number];

/** The records under a prefix past `after`, page after page in key order until c-storage says no
 * more. A page that does not move past the last key read (an empty one with more left, or a
 * c-storage that ignores `after`) is a fault, never a loop. */
export async function* pagesOf(
  storage: RecordStore,
  prefix: string,
  after: string | undefined,
  kind: string,
) {
  let cursor = after;
  for (;;) {
    const page = await storage.listRecords(prefix, cursor);
    const first = page.records.at(0);
    if (page.more && (!first || (cursor !== undefined && first.key <= cursor)))
      throw new Error(`the ${kind} list is longer than c-storage returns`);
    yield* page.records;
    if (!page.more) return;
    cursor = page.records[page.records.length - 1].key;
  }
}

/** What a `change` of {@link rewrite} gives: the record to write over the one read, with what the
 * call answers once it is written; or only the answer, where nothing is to be written. */
export type Change<A> = { next: unknown; answer: A } | { answer: A };

/**
 * A record changed in place: `read` it with its tag (a record not there is null), let `change` give
 * the next record or stop with an answer, and write it over that tag. A write that finds the record
 * moved reads again and changes again, {@link ATTEMPTS} times at most, then a fault (a 503) with
 * `failure` for its message. A `change` that throws ends the call with what it throws. Only the
 * store's write is used, so a caller may hand one that does more at it (`whole.ts`'s).
 */
export async function rewrite<H extends { tag: string | null } | null, A>(
  storage: Pick<RecordStore, 'putRecord'>,
  key: string,
  read: () => Promise<H>,
  change: (held: H) => Change<A> | Promise<Change<A>>,
  failure: string,
): Promise<A> {
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const held = await read();
    const done = await change(held);
    if (!('next' in done)) return done.answer;
    if ((await storage.putRecord(key, done.next, held?.tag ?? null)) !== 'moved')
      return done.answer;
  }
  throw new CStorageError(412, failure);
}

/** The reads and writes every record route shares, over one record store. Reader-held: a route
 * module is handed a company's client and no whole one, but nothing but review stops a list written
 * inline again.
 * `every` reads a whole list under a prefix, each record parsed; the paging under it is `pagesOf`'s. */
export function recordTools(storage: RecordStore) {
  /** Every record under a prefix, never short: page after page until c-storage says no more. */
  async function every<T>(prefix: string, schema: z.ZodType<T>, kind: string) {
    const all: StoredEntry[] = [];
    for await (const entry of pagesOf(storage, prefix, undefined, kind)) all.push(entry);
    return all.map((stored) => ({
      key: stored.key,
      record: parsed(schema, `${/^[aeiou]/.test(kind) ? 'an' : 'a'} ${kind}`, stored),
      tag: stored.tag,
    }));
  }

  /** One record written once under its fresh key. The write may have landed while its answer was
   * lost: the record is there, or the failure stands. */
  async function writeNew(key: string, record: unknown) {
    let moved = false;
    try {
      moved = (await storage.putRecord(key, record, null)) === 'moved';
    } catch (error) {
      if (!(await storage.getRecord(key))) throw error;
    }
    if (moved) throw new CStorageError(412, 'a record already sat under a fresh id');
  }

  return { parsed, every, writeNew };
}
