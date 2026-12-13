import {
  byCode,
  type CopyKind,
  type CopyMoved,
  type CustomerDoc,
  fromBase64,
  type EmployeeDoc,
  type HeldCopies,
  type ProductDoc,
  type SavedEmployee,
  scramble,
  sha256Hex,
  type StaffSetup,
  staffCopyDataSchema,
  type StoredCustomers,
  storedCustomersSchema,
  type StoredProducts,
  storedProductsSchema,
  toBase64,
  unscramble,
  versionAfter,
} from '@credo/shared';
import {
  experimental_createQueryPersister as createQueryPersister,
  type PersistedQuery,
} from '@tanstack/query-persist-client-core';
import { type QueryClient, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import type { Api } from './api';
import { type PageProps, refusal } from './page';

/** What each copy holds, in code order, with the version it was read at, which the next check sends,
 * so an answer of "no change" keeps it. */
export type CopyData = {
  staff: { version: string; setup: StaffSetup; people: EmployeeDoc[] };
  customers: { version: string } & StoredCustomers;
  products: { version: string } & StoredProducts;
};
type Doc = { staff: EmployeeDoc; customers: CustomerDoc; products: ProductDoc };

type Reply = { changed: false; version: string } | { changed: true; version: string; data: object };

/** What a copy's call is given: the version held, and the mark of a read no person asked for. */
type Sent = [version: string, asked?: true];

/** What a copy depends on the kind for: its query key, its call, the shared schema of its data, the
 * list its records sit in and the record of a doc (its id and its code). Staff's key stays
 * `['employees']`. */
export const COPIES = {
  staff: {
    key: ['employees'] as const,
    call: (api: Api, ...sent: Sent): Promise<Reply> => api.staffCopy(...sent),
    schema: staffCopyDataSchema,
    list: 'people',
    recordOf: (doc: EmployeeDoc) => doc.employee,
  },
  customers: {
    key: ['customers'] as const,
    call: (api: Api, ...sent: Sent): Promise<Reply> => api.customersCopy(...sent),
    schema: storedCustomersSchema,
    list: 'records',
    recordOf: (doc: CustomerDoc) => doc.record,
  },
  products: {
    key: ['products'] as const,
    call: (api: Api, ...sent: Sent): Promise<Reply> => api.productsCopy(...sent),
    schema: storedProductsSchema,
    list: 'records',
    recordOf: (doc: ProductDoc) => doc.record,
  },
} as const;
const KINDS = Object.keys(COPIES) as CopyKind[];

/** A copy with its list changed by `change` and put in code order: the back end keeps a list in the
 * order its records were added, and every page draws it by code. */
function withList<K extends CopyKind>(
  kind: K,
  held: CopyData[K],
  change = (docs: Doc[K][]) => docs,
) {
  const { list, recordOf } = COPIES[kind] as unknown as {
    list: string;
    recordOf: (doc: Doc[K]) => { id: string; code: string };
  };
  const docs = change((held as unknown as Record<string, Doc[K][]>)[list]);
  const sorted = [...docs].sort((a, b) => byCode(recordOf(a), recordOf(b)));
  return { ...held, [list]: sorted };
}

/** How often the app asks which copies moved, while its page is shown and the device online: a copy
 * checked less than this long ago is drawn without a check when a page opens. */
export const CHECK_EVERY_MS = 60_000;

/** How many of the page's own writes each app has put into each kind of copy: a check that began
 * before a write to its kind ends after it, and must not undo it. A write to another kind is no
 * reason to distrust a copy. */
const writes = new WeakMap<QueryClient, Partial<Record<CopyKind, number>>>();
const writesOf = (client: QueryClient, kind: CopyKind) => writes.get(client)?.[kind] ?? 0;

/** One read of a copy: it sends the version of the data held and keeps that data when the BFF says
 * nothing changed. A read a write overlapped leaves the version blank, so the next brings everything.
 * `asked` is a read no person made, after the app's own ask. */
async function readCopy<K extends CopyKind>(
  client: QueryClient,
  kind: K,
  page: PageProps,
  ...asked: [true?]
): Promise<CopyData[K]> {
  type Held = CopyData[K];
  const { key, call } = COPIES[kind];
  const held = client.getQueryData<Held>(key);
  const before = writesOf(client, kind);
  let reply;
  try {
    reply = await call(page.api, held?.version ?? '', ...asked);
  } catch (error) {
    refusal(error, page);
    throw error;
  }
  // What this person may do is worked out from the staff's records: where those moved, the app asks who
  // they are again, and the menu, the pages and the items they may no longer see stop being drawn.
  if (kind === 'staff' && held && reply.changed) page.onStaffMoved?.();
  // (Nothing held means the version sent was blank, and a blank version is answered whole.)
  const answered = reply.changed
    ? withList(kind, { version: reply.version, ...reply.data } as Held)
    : (held as Held);
  if (writesOf(client, kind) !== before) {
    // A write while nothing was held had no copy to go into: the read fills the copy, and its
    // version stays blank, since the answer may not hold that write.
    return { ...(client.getQueryData<Held>(key) ?? answered), version: '' };
  }
  return answered;
}

/**
 * The app's one ask, alive while someone is signed in: every minute while the page is shown and the
 * device online, and at once when it is shown again a minute or more after the last, one call says
 * which of the copies held here moved. Each that moved is read again by its own call; any other is as
 * good as checked now. A failed ask leaves the copies drawn and marks their last check failed.
 * A copy that changed while the ask was out was not asked about, and is left to the next.
 */
export function useCopiesAsk(page: PageProps) {
  const client = useQueryClient();
  useQuery({
    queryKey: ['copies-ask'],
    staleTime: CHECK_EVERY_MS,
    refetchInterval: CHECK_EVERY_MS,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    queryFn: async () => {
      const versionOf = (kind: CopyKind) =>
        client.getQueryData<CopyData[CopyKind]>(COPIES[kind].key)?.version;
      const kinds = KINDS.filter((kind) => versionOf(kind) !== undefined);
      if (kinds.length === 0) return null;
      const held: HeldCopies = Object.fromEntries(kinds.map((kind) => [kind, versionOf(kind)]));
      const outcome = await page.api.checkCopies(held).catch((error: unknown) => {
        refusal(error, page);
        return { error: error as Error };
      });
      for (const kind of kinds) {
        const { key } = COPIES[kind];
        if (versionOf(kind) !== held[kind]) continue;
        if ('error' in outcome) {
          // (A copy whose version has just been read is in the cache.)
          const query = client.getQueryCache().find({ queryKey: key, exact: true })!;
          query.setState({ status: 'error', error: outcome.error });
        } else if (outcome.includes(kind)) {
          void client
            .fetchQuery({ queryKey: key, queryFn: () => readCopy(client, kind, page, true) })
            // The copy's own state says it failed, as at any check.
            .catch(() => undefined);
        } else {
          client.setQueryData(key, (same: unknown) => same, { updatedAt: Date.now() });
        }
      }
      return null;
    },
  });
}

/**
 * One copy as one load of a page: the last data at once, a check beside it where the last is a minute
 * old; the app's own ask (`useCopiesAsk`) keeps it current from then on. "No change" still renews the
 * time of the last check. A page that shows no age asks `every` to check at each open.
 */
export function useCopy<K extends CopyKind>(
  kind: K,
  page: PageProps,
  { every = false }: { every?: boolean } = {},
) {
  const client = useQueryClient();
  const { key } = COPIES[kind];
  const query = useQuery({
    queryKey: key,
    staleTime: CHECK_EVERY_MS,
    // A page with no age line checks at every open, whatever the age of the copy.
    refetchOnMount: every ? 'always' : true,
    queryFn: () => readCopy(client, kind, page),
  });
  const failed = query.isError;
  const data = query.data ?? null;
  return {
    status: data ? ('ready' as const) : failed ? ('failed' as const) : ('loading' as const),
    data,
    /** When the copy was last checked, a time in milliseconds; null before the first check. */
    checkedAt: data ? query.dataUpdatedAt : null,
    /** The last check failed and the copy drawn is the one before it. */
    checkFailed: failed && data !== null,
    checking: query.isFetching,
    /** Checks now, whatever the age of the copy; ends when the check does. */
    check: () => query.refetch(),
    /** Checks now and does not wait for it. */
    refresh: () => void query.refetch(),
    /** Empties the copy and reads it again, as a first visit: a failed first read tried again. */
    reload: () => void client.resetQueries({ queryKey: key, exact: true }),
  };
}

/** How a page that names one record by its address stands: a record the copy lacks may have been added
 * since the copy was checked, so it is checked once more; `ready` with the record still not there, after
 * a check made since the page opened, says that there is none. */
export function useSought(
  copy: Pick<ReturnType<typeof useCopy>, 'status' | 'data' | 'checkedAt' | 'checking' | 'refresh'>,
  there: boolean,
) {
  const [opened] = useState(() => Date.now());
  const missing = copy.data !== null && !there;
  const checkedSince = copy.checkedAt !== null && copy.checkedAt >= opened;
  const asked = useRef(false);
  useEffect(() => {
    if (missing && !checkedSince && !copy.checking && !asked.current) {
      asked.current = true;
      copy.refresh();
    }
  }, [missing, checkedSince, copy]);
  if (copy.status === 'failed') return 'failed' as const;
  const looking = copy.data === null || (missing && !(checkedSince && !copy.checking));
  return looking ? ('loading' as const) : ('ready' as const);
}

/** A write of the page's own, put into the copy as its answer says: the record of this id goes and
 * `doc`, none for a delete, comes in its place, with the time of the last check left as it was. A copy
 * held at the version the write found (`moved`) is then at the one it left. Any other lacks what others
 * wrote meanwhile, or is put a record no answer gives a version for: its version goes blank, so the
 * next check brings the whole of it. A copy not held has nothing to put it in. */
function written<K extends CopyKind>(
  client: QueryClient,
  kind: K,
  id: string,
  doc: Doc[K] | null,
  moved: CopyMoved | null,
) {
  const { key, recordOf } = COPIES[kind] as unknown as {
    key: readonly string[];
    recordOf: (doc: Doc[K]) => { id: string };
  };
  const checked = client.getQueryState(key)?.dataUpdatedAt;
  writes.set(client, { ...writes.get(client), [kind]: writesOf(client, kind) + 1 });
  client.setQueryData<CopyData[K]>(
    key,
    (held) =>
      held && {
        ...withList(kind, held, (docs) => [
          ...docs.filter((one) => recordOf(one).id !== id),
          ...(doc ? [doc] : []),
        ]),
        version: moved ? versionAfter(held.version, moved) : '',
      },
    checked === undefined ? undefined : { updatedAt: checked },
  );
  void persisters.get(client)?.get(kind)?.persist(client);
}

/** A record as a write answered it, or as a refusal carried it, put into the copy. */
export function putDoc<K extends CopyKind>(
  client: QueryClient,
  kind: K,
  doc: Doc[K],
  moved: CopyMoved | null = null,
) {
  const { recordOf } = COPIES[kind] as unknown as { recordOf: (doc: Doc[K]) => { id: string } };
  written(client, kind, recordOf(doc).id, doc, moved);
}

/** A person as a change to them answered, put into the staff's copy with how it moved their list. */
export const putPerson = (client: QueryClient, { copy, ...doc }: SavedEmployee) =>
  putDoc(client, 'staff', doc, copy);

/** A record the page deleted, taken out of the copy, so no page draws itself with it. */
export function dropDoc(
  client: QueryClient,
  kind: CopyKind,
  id: string,
  moved: CopyMoved | null = null,
) {
  written(client, kind, id, null, moved);
}

/** What the browser keeps copies in: IndexedDB's `idb-keyval` in the real build, a map in a test. */
export type KeyValue = {
  get: (key: string) => Promise<string | undefined>;
  set: (key: string, value: string) => Promise<unknown>;
  del: (key: string) => Promise<unknown>;
  keys: () => Promise<string[]>;
};

/** The same store when the page's body encoding is on: each value is kept sealed (the tunnel's
 * codec, as base64 text), so devtools' Application tab shows none of a company's records. A copy
 * kept in the other mode does not open: it is removed and read as none, so the copy is read again
 * whole. A sealed value read by a plain store is not JSON, which the persister drops as it drops a
 * copy of the wrong shape. */
export function scrambledStore(kv: KeyValue): KeyValue {
  return {
    ...kv,
    get: async (key) => {
      const stored = await kv.get(key);
      if (stored === undefined) return undefined;
      const sealed = fromBase64(stored);
      const opened = sealed && (await unscramble(sealed));
      if (opened) return new TextDecoder().decode(opened);
      await kv.del(key);
      return undefined;
    },
    set: async (key, value) =>
      kv.set(
        key,
        toBase64(
          await scramble(
            new TextEncoder().encode(value),
            crypto.getRandomValues(new Uint8Array(16)),
          ),
        ),
      ),
  };
}

/** Raised when what a copy keeps changes shape: a copy of another format is no copy. */
const FORMAT = '3';
const STORED = 'copy/';

/** The copy of one kind kept for one company and one session: under the company's code, a short
 * hash of the session's handle (never the handle) and the kind, in the one place the query's own key lands. */
function copyPersister(
  kv: KeyValue,
  code: string,
  handle: string,
  kind: CopyKind,
  session: { ended: boolean },
) {
  const { key, schema } = COPIES[kind];
  const place = async () => `${STORED}${code}/${(await sha256Hex(handle)).slice(0, 16)}/${kind}`;
  const persister = createQueryPersister<string>({
    storage: {
      getItem: async () => kv.get(await place()),
      // A session that has ended keeps nothing: a check still out when the person signed out ends later.
      setItem: async (_key, value) => {
        if (!session.ended) await kv.set(await place(), value);
      },
      removeItem: async () => {
        await kv.del(await place());
      },
    },
    // A copy is checked on every open anyway, so it is kept until replaced: the default of a day
    // would drop what a long weekend left, and Monday would open on a spinner.
    maxAge: Infinity,
    buster: FORMAT,
    // A copy whose data the shared schema refuses is no copy: the persister drops it.
    deserialize: (stored) => {
      const held = JSON.parse(stored) as PersistedQuery;
      const { version, ...data } = held.state.data as { version: string };
      if (typeof version !== 'string') throw new Error('a copy has a version');
      schema.parse(data);
      return held;
    },
  });
  return {
    kind,
    persisterFn: persister.persisterFn,
    persist: (client: QueryClient) => persister.persistQueryByKey(key, client),
    /** The session this copy was made for is over: nothing is kept from now on. */
    end: () => {
      session.ended = true;
    },
    /** This session's copy removed from the browser. */
    clear: async () => {
      await kv.del(await place());
    },
  };
}
export type CopyPersister = ReturnType<typeof copyPersister>;

/** One persister for each kind of copy. */
export const copyPersisters = (kv: KeyValue, code: string, handle: string): CopyPersister[] => {
  const session = { ended: false };
  return KINDS.map((kind) => copyPersister(kv, code, handle, kind, session));
};

/** Every copy this browser holds, any company's, any session's: signing in or out leaves none. */
export async function clearCopies(kv: KeyValue | undefined) {
  if (!kv) return;
  for (const key of await kv.keys()) {
    if (key.startsWith(STORED)) await kv.del(key);
  }
}

const persisters = new WeakMap<QueryClient, Map<CopyKind, CopyPersister>>();

/** Keeps this app's copies in the browser: each kind's query, through its `persister`. */
export function persistCopies(client: QueryClient, kept: CopyPersister[]) {
  // The persisters of an earlier session end with it.
  for (const old of persisters.get(client)?.values() ?? []) {
    if (!kept.includes(old)) old.end();
  }
  persisters.set(client, new Map(kept.map((one) => [one.kind, one])));
  for (const one of kept) {
    client.setQueryDefaults(COPIES[one.kind].key, { persister: one.persisterFn });
  }
}

/** The session's copies are over: nothing more is kept in the browser, whatever call is still out. */
export function endCopies(client: QueryClient) {
  for (const one of persisters.get(client)?.values() ?? []) one.end();
}

/** A copy emptied, here and in the browser, by a write elsewhere that changes what it holds: the
 * next page that opens has nothing to draw and reads it whole, whatever the age of what was held. */
export async function dropCopy(client: QueryClient, kind: CopyKind) {
  const stored = persisters.get(client)?.get(kind)?.clear();
  await client.resetQueries({ queryKey: COPIES[kind].key, exact: true });
  await stored;
}
