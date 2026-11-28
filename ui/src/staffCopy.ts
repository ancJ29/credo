import {
  byCode,
  type EmployeeDoc,
  sha256Hex,
  type StaffSetup,
  staffCopyDataSchema,
} from '@credo/shared';
import {
  experimental_createQueryPersister as createQueryPersister,
  type PersistedQuery,
} from '@tanstack/query-persist-client-core';
import { type QueryClient, useQuery, useQueryClient } from '@tanstack/react-query';
import { type PageProps, refusal } from './page';

/** The staff copy: the setup and every person, as one query of the signed-in app. It holds the
 * version it was read at, which the next check sends, so an answer of "no change" keeps it. */
export const STAFF_KEY = ['employees'] as const;
export type StaffData = { version: string; setup: StaffSetup; people: EmployeeDoc[] };

/** A copy checked less than this long ago is drawn without a check when a page opens. */
export const CHECK_EVERY_MS = 60_000;
/** A tab shown again checks the copy only when the last check is this old or older. */
export const TAB_CHECK_MS = 600_000;

/** How many of the page's own writes each app has put into the copy: a check that began before a
 * write ends after it, and must not undo it. */
const writes = new WeakMap<QueryClient, number>();
const writesOf = (client: QueryClient) => writes.get(client) ?? 0;

/**
 * The staff copy as one load of a page: the last data at once, a check beside it. A check sends the
 * version of the data held and keeps that data when the BFF says nothing changed, which still
 * renews the time of the last check. A check a write overlapped leaves the version blank, so the
 * next check brings everything.
 */
export function useStaffCopy(page: PageProps) {
  const client = useQueryClient();
  const { api } = page;
  const query = useQuery({
    queryKey: STAFF_KEY,
    staleTime: CHECK_EVERY_MS,
    refetchOnWindowFocus: (held) => Date.now() - held.state.dataUpdatedAt >= TAB_CHECK_MS,
    queryFn: async (): Promise<StaffData> => {
      const held = client.getQueryData<StaffData>(STAFF_KEY);
      const before = writesOf(client);
      let reply;
      try {
        reply = await api.staffCopy(held?.version ?? '');
      } catch (error) {
        // A 403 drops the copy: what the person may see has changed.
        if (refusal(error, page) === 'forbidden') void forget(client);
        throw error;
      }
      const now = client.getQueryData<StaffData>(STAFF_KEY);
      if (writesOf(client) !== before) return { ...(now as StaffData), version: '' };
      if (!reply.changed) return held as StaffData;
      return { version: reply.version, ...reply.data };
    },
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
    /** Checks now, whatever the age of the copy. */
    refresh: () => void query.refetch(),
    /** Empties the copy and reads it again, as a first visit: a failed first read tried again. */
    reload: () => void client.resetQueries({ queryKey: STAFF_KEY, exact: true }),
  };
}

/** The copy's doc of a person, a write the page made answered with it: put into the copy with the
 * version kept, and the time of the last check left as it was. A copy not held has nothing to put it in. */
export function putStaffDoc(client: QueryClient, doc: EmployeeDoc) {
  const checked = client.getQueryState(STAFF_KEY)?.dataUpdatedAt;
  writes.set(client, writesOf(client) + 1);
  client.setQueryData<StaffData>(
    STAFF_KEY,
    (held) =>
      held && {
        ...held,
        people: [...held.people.filter((one) => one.employee.id !== doc.employee.id), doc].sort(
          (a, b) => byCode(a.employee, b.employee),
        ),
      },
    checked === undefined ? undefined : { updatedAt: checked },
  );
  void persisters.get(client)?.persist(client);
}

/** What the browser keeps copies in: IndexedDB's `idb-keyval` in the real build, a map in a test. */
export type KeyValue = {
  get: (key: string) => Promise<string | undefined>;
  set: (key: string, value: string) => Promise<unknown>;
  del: (key: string) => Promise<unknown>;
  keys: () => Promise<string[]>;
};

/** Raised when what the copy keeps changes shape: a copy of another format is no copy. */
const FORMAT = '1';
const STORED = 'staff/';

/** The copy kept for one company and one session: under the company's code, a short hash of the
 * session's handle (never the handle) and `staff`, in the one place the query's own key lands. */
export function staffPersister(kv: KeyValue, code: string, handle: string) {
  const place = async () => `${STORED}${code}/${(await sha256Hex(handle)).slice(0, 16)}/staff`;
  const persister = createQueryPersister<string>({
    storage: {
      getItem: async () => kv.get(await place()),
      setItem: async (_key, value) => kv.set(await place(), value),
      removeItem: async () => {
        await kv.del(await place());
      },
    },
    buster: FORMAT,
    // A copy whose data the shared schema refuses is no copy: the persister drops it.
    deserialize: (stored) => {
      const held = JSON.parse(stored) as PersistedQuery;
      const { version, ...data } = held.state.data as StaffData;
      if (typeof version !== 'string') throw new Error('a copy has a version');
      staffCopyDataSchema.parse(data);
      return held;
    },
  });
  return {
    persisterFn: persister.persisterFn,
    persist: (client: QueryClient) => persister.persistQueryByKey(STAFF_KEY, client),
    /** This session's copy removed from the browser. */
    clear: async () => {
      await kv.del(await place());
    },
  };
}
export type StaffPersister = ReturnType<typeof staffPersister>;

/** Every copy this browser holds, any company's, any session's: signing in or out leaves none. */
export async function clearStaffCopies(kv: KeyValue | undefined) {
  if (!kv) return;
  for (const key of await kv.keys()) {
    if (key.startsWith(STORED)) await kv.del(key);
  }
}

const persisters = new WeakMap<QueryClient, StaffPersister>();

/** Keeps this app's copy in the browser: the staff query alone, through `persister`. */
export function persistStaffCopy(client: QueryClient, persister: StaffPersister) {
  persisters.set(client, persister);
  client.setQueryDefaults(STAFF_KEY, { persister: persister.persisterFn });
}

/** The copy emptied, here and in the browser, by a write elsewhere that changes what it holds: the
 * next page that opens has nothing to draw and reads it whole, whatever the age of what was held. */
export async function dropStaffCopy(client: QueryClient) {
  const stored = persisters.get(client)?.clear();
  await client.resetQueries({ queryKey: STAFF_KEY, exact: true });
  await stored;
}

/** The copy dropped, here and in the browser: the check that is refused ends with no data. */
async function forget(client: QueryClient) {
  client.getQueryCache().find({ queryKey: STAFF_KEY, exact: true })?.setState({
    data: undefined,
    dataUpdatedAt: 0,
  });
  await persisters.get(client)?.clear();
}
