import {
  addDays,
  byCode,
  type CopiesReply,
  type CopyKind,
  type CopyMoved,
  type CopyName,
  copyPartsOf,
  DAY_COPIES,
  HELD_COPIES_MAX,
  LIST_COPIES,
  MADE_DAYS,
  type ListFieldsData,
  storedListFieldsSchema,
  type CustomerDoc,
  type DayCopy,
  dayCopy,
  deliveriesCopyDataSchema,
  type DeliveriesCopyData,
  type DeliveryDoc,
  newestOrdersFirst,
  type OrderDoc,
  type SavedDelivery,
  type SavedOrder,
  type StoredOrders,
  storedOrdersSchema,
  fromBase64,
  type EmployeeDoc,
  type HeldCopies,
  ORDER_LIST_DAYS,
  type ProductDoc,
  type SavedEmployee,
  scramble,
  sha256Hex,
  type RoundDoc,
  type StaffSetup,
  staffCopyDataSchema,
  type StoredCustomers,
  storedCustomersSchema,
  type StoredClosedDays,
  storedClosedDaysSchema,
  type StoredProducts,
  storedProductsSchema,
  type StoredRounds,
  storedRoundsSchema,
  type StoredStock,
  storedStockSchema,
  toBase64,
  unscramble,
  type UserView,
  versionAfter,
  WITHHELD_MARK,
  COPY_RIGHTS,
  copySentTo,
  madeDaysFor,
  madeOn,
  numberOrder,
  PERSONAL_MARK,
  personalSentTo,
  partSent,
  sentInPart,
  withheldVersion,
} from '@credo/shared';
import {
  experimental_createQueryPersister as createQueryPersister,
  type PersistedQuery,
} from '@tanstack/query-persist-client-core';
import { type QueryClient, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { type Api, ApiError, type CopiesChecked } from './api';
import { localDayOf } from './day';
import { type PageProps, refusal } from './page';

/** What each copy holds, in the order its kind is drawn in, with the version it was read at, which the
 * next check sends, so an answer of "no change" keeps it. A kind kept by day is a copy of each day. */
export type CopyData = {
  staff: { version: string; setup: StaffSetup; people: EmployeeDoc[] };
  customers: { version: string } & StoredCustomers;
  products: { version: string } & StoredProducts;
  /** The products' two figures, one record a product the company's orders or counts have named. */
  stock: { version: string } & StoredStock;
  /** Every driver's stored orders of their days, one record a driver. */
  rounds: { version: string } & StoredRounds;
  orders: { version: string } & StoredOrders;
  deliveries: { version: string } & DeliveriesCopyData;
  'closed-days': { version: string } & StoredClosedDays;
  /** The own fields of the lists: a copy that is no list, so no record of it is ever written. */
  'list-fields': { version: string } & ListFieldsData;
};
/** A product's figures as the list keeps them. */
type StockDoc = StoredStock['records'][number];
/** A closed day as its day's list keeps it. */
type ClosedDoc = StoredClosedDays['records'][number];
type Doc = {
  staff: EmployeeDoc;
  customers: CustomerDoc;
  products: ProductDoc;
  stock: StockDoc;
  rounds: RoundDoc;
  orders: OrderDoc;
  deliveries: DeliveryDoc;
  'closed-days': ClosedDoc;
  'list-fields': never;
};
/** The kind of a copy of this name. */
type KindOf<N extends CopyName> = N extends `${infer K extends DayCopy}/${string}`
  ? K
  : Extract<N, CopyKind>;

type Reply = { changed: false; version: string } | { changed: true; version: string; data: object };

const codeOrder =
  <D>(recordOf: (doc: D) => { code: string }) =>
  (a: D, b: D) =>
    byCode(recordOf(a), recordOf(b));

/** What a copy depends on the kind for: its query key (a day's is the kind's with the day after it), its
 * call, the shared schema of its data, the list its records sit in, the record of a doc and the order
 * the pages draw them in. Staff's key stays `['employees']`. */
export const COPIES = {
  staff: {
    key: ['employees'] as const,
    call: (api: Api, version: string): Promise<Reply> => api.staffCopy(version),
    schema: staffCopyDataSchema,
    list: 'people',
    recordOf: (doc: EmployeeDoc) => doc.employee,
    order: codeOrder((doc: EmployeeDoc) => doc.employee),
  },
  customers: {
    key: ['customers'] as const,
    call: (api: Api, version: string): Promise<Reply> => api.customersCopy(version),
    schema: storedCustomersSchema,
    list: 'records',
    recordOf: (doc: CustomerDoc) => doc.record,
    order: codeOrder((doc: CustomerDoc) => doc.record),
  },
  products: {
    key: ['products'] as const,
    call: (api: Api, version: string): Promise<Reply> => api.productsCopy(version),
    schema: storedProductsSchema,
    list: 'records',
    recordOf: (doc: ProductDoc) => doc.record,
    order: codeOrder((doc: ProductDoc) => doc.record),
  },
  stock: {
    key: ['stock'] as const,
    call: (api: Api, version: string): Promise<Reply> => api.stockCopy(version),
    schema: storedStockSchema,
    list: 'records',
    recordOf: (doc: StockDoc) => doc.record,
    /** By the product's id: a stable order, which no page draws. */
    order: ({ record: a }: StockDoc, { record: b }: StockDoc) => a.id.localeCompare(b.id),
  },
  rounds: {
    key: ['rounds'] as const,
    call: (api: Api, version: string): Promise<Reply> => api.roundsCopy(version),
    schema: storedRoundsSchema,
    list: 'records',
    /** By the driver's id: a stable order, which no page draws. */
    order: ({ record: a }: RoundDoc, { record: b }: RoundDoc) => a.id.localeCompare(b.id),
  },
  'list-fields': {
    key: ['list-fields'] as const,
    call: (api: Api, version: string): Promise<Reply> => api.listFieldsCopy(version),
    schema: storedListFieldsSchema,
  },
  orders: {
    key: ['orders'] as const,
    call: (api: Api, version: string, day: string): Promise<Reply> => api.ordersCopy(day, version),
    schema: storedOrdersSchema,
    list: 'records',
    recordOf: (doc: OrderDoc) => doc.record,
    order: ({ record: a }: OrderDoc, { record: b }: OrderDoc) => newestOrdersFirst(a, b),
  },
  deliveries: {
    key: ['deliveries'] as const,
    call: (api: Api, version: string, day: string): Promise<Reply> =>
      api.deliveriesCopy(day, version),
    schema: deliveriesCopyDataSchema,
    list: 'records',
    recordOf: (doc: DeliveryDoc) => doc.record,
    /** By number: a made-day's list as the back end keeps it; the pages order them (`sees.ts`). */
    order: ({ record: a }: DeliveryDoc, { record: b }: DeliveryDoc) =>
      numberOrder(a.number, b.number),
  },
  'closed-days': {
    key: ['closed-days'] as const,
    call: (api: Api, version: string, day: string): Promise<Reply> =>
      api.closedDaysCopy(day, version),
    schema: storedClosedDaysSchema,
    list: 'records',
    /** By the driver's code. */
    order: ({ record: a }: ClosedDoc, { record: b }: ClosedDoc) =>
      a.driver.code.localeCompare(b.driver.code),
  },
} as const;

/** The key a copy is held under in the query client. */
function keyOf(name: CopyName): readonly string[] {
  const { kind, day } = copyPartsOf(name);
  return day === undefined ? COPIES[kind].key : [...COPIES[kind].key, day];
}
/** A copy's call, by its name. */
function callOf(name: CopyName, api: Api, version: string) {
  const { kind, day } = copyPartsOf(name);
  return day === undefined ? COPIES[kind].call(api, version) : COPIES[kind].call(api, version, day);
}

/** A copy with its list changed by `change` and put in its kind's order: the back end keeps a list in
 * the order its records were added. */
function withList<K extends CopyKind>(
  kind: K,
  held: CopyData[K],
  change = (docs: Doc[K][]) => docs,
) {
  const { list, order } = COPIES[kind] as unknown as {
    list?: string;
    order: (a: Doc[K], b: Doc[K]) => number;
  };
  // A copy that is no list (the lists' own fields) holds no record to put in order.
  if (list === undefined) return held;
  const docs = change((held as unknown as Record<string, Doc[K][]>)[list]);
  return { ...held, [list]: [...docs].sort(order) };
}

/** How often the app asks which copies moved, while its page is shown and the device online: a copy
 * checked less than this long ago is drawn without a check when a page opens. */
export const CHECK_EVERY_MS = 60_000;

/** How many of the page's own writes each app has put into each copy: a check that began before a write
 * to its copy ends after it, and must not undo it. A write to another copy is no reason to distrust
 * this one. */
const writes = new WeakMap<QueryClient, Partial<Record<CopyName, number>>>();
const writesOf = (client: QueryClient, name: CopyName) => writes.get(client)?.[name] ?? 0;
const countWrite = (client: QueryClient, name: CopyName) =>
  writes.set(client, { ...writes.get(client), [name]: writesOf(client, name) + 1 });

/** When each app last read a copy because a person opened it, which is what keeps them signed in: the app's
 * own ask does not. */
const openedAt = new WeakMap<QueryClient, number>();
/** How long copies just checked may open page after page with no call. A session is made longer on a use in
 * its last three days, so one call in half a day keeps whoever only reads lists signed in. */
export const RENEW_AFTER_MS = 12 * 60 * 60_000;
const renewIsDue = (client: QueryClient) =>
  Date.now() - (openedAt.get(client) ?? Infinity) >= RENEW_AFTER_MS;

/** One read of a copy a page opened: it sends the version of the data held and keeps that data when the BFF
 * says nothing changed. A read a write overlapped leaves the version blank, so the next brings everything. */
async function readCopy<N extends CopyName>(
  client: QueryClient,
  name: N,
  page: PageProps,
): Promise<CopyData[KindOf<N>]> {
  type Held = CopyData[KindOf<N>];
  const kind = copyPartsOf(name).kind as KindOf<N>;
  const key = keyOf(name);
  const held = client.getQueryData<Held>(key);
  const before = writesOf(client, name);
  openedAt.set(client, Date.now());
  let reply;
  try {
    reply = await callOf(name, page.api, held?.version ?? '');
  } catch (error) {
    refusal(error, page);
    throw error;
  }
  // (Nothing held means the version sent was blank, and a blank version is answered whole.)
  const answered = reply.changed
    ? withList(kind, { version: reply.version, ...reply.data } as Held)
    : (held as Held);
  if (writesOf(client, name) !== before) {
    // A write while nothing was held had no copy to go into: the read fills the copy, and its
    // version stays blank, since the answer may not hold that write.
    return { ...(client.getQueryData<Held>(key) ?? answered), version: '' };
  }
  return answered;
}

/** A day of a list kept by day as the minute's ask sees it: the day, whether a page draws it now, whether a
 * read of it failed while a page draws it, and what the device holds of it. */
type AskedDay = {
  day: string;
  drawn: boolean;
  failed: boolean;
  held: CopyData[DayCopy] | undefined;
  /** The day is over by the device's date and its last check was made before it was over. */
  unfinished: boolean;
};

/** Which days of each list kept by day the minute's ask names, besides the last week's (`ORDER_LIST_DAYS`),
 * which are always named: a day that may still change. A day of orders or of closed days that a page draws; a
 * day of deliveries that a read failed, an older made-day that still holds a waiting delivery, one's own or, as a part
 * says, somebody else's (`othersWait`: it may be given to this person) (once all
 * are delivered or cancelled it can no longer change: nothing is added to a past made-day), and one last checked
 * before it was over (a tab asleep for a week has read the day before it ended). Any other is
 * checked when a page opens it. One entry a kind, so that a kind to come names its own, or it does not
 * compile. */
const MAY_CHANGE: Record<DayCopy, (one: AskedDay) => boolean> = {
  orders: ({ drawn }) => drawn,
  'closed-days': ({ drawn }) => drawn,
  deliveries: ({ failed, held, unfinished }) =>
    failed ||
    unfinished || // (a day with no data was never checked, and is one)
    (held as CopyData['deliveries']).othersWait === true ||
    (held as CopyData['deliveries']).records.some(({ record }) => record.state === 'waiting'),
};

/** Whether a day is over by the device's date and the check at `checkedAt` was made while it was not. */
const endedSince = (day: string, checkedAt: number, today: string) =>
  day < today && localDayOf(checkedAt) <= day;

/** The copies the app asks about, the ones that matter most first: every list, then the days of the last week
 * of each list kept by day, then the others that may change (`MAY_CHANGE`), the newest first. */
function askedAbout(client: QueryClient, today: string): CopyName[] {
  const week = addDays(today, 1 - ORDER_LIST_DAYS);
  const days = DAY_COPIES.flatMap((kind) =>
    client
      .getQueryCache()
      .findAll({ queryKey: COPIES[kind].key })
      .map((query) => {
        const day = query.queryKey[1] as string;
        const one: AskedDay = {
          day,
          drawn: query.isActive(),
          failed: query.state.status === 'error' && query.isActive(),
          held: (query.state.data as CopyData[DayCopy] | undefined) ?? undefined,
          unfinished: endedSince(day, query.state.dataUpdatedAt, today),
        };
        return { kind, one, recent: day >= week };
      })
      .filter(({ kind: of, one, recent }) => recent || MAY_CHANGE[of](one)),
  );
  const ordered = [
    ...days.filter(({ recent }) => recent),
    ...days.filter(({ recent }) => !recent).sort((a, b) => b.one.day.localeCompare(a.one.day)),
  ];
  return [...LIST_COPIES, ...ordered.map(({ kind, one }) => dayCopy(kind, one.day))];
}

/** What the ask sends of a copy: the version held, or null for one a page draws and could not read, which
 * is asked for whole. Any other copy that is not held is none of its business. */
function askedAt(client: QueryClient, name: CopyName) {
  const query = client
    .getQueryCache()
    .find<CopyData[CopyKind]>({ queryKey: keyOf(name), exact: true });
  // drawn with nothing held and no read out: one that failed, or one emptied to be asked (`usePersonalKept`)
  const empty =
    query?.state.status === 'error' || query?.state.fetchStatus === 'idle' ? query : undefined;
  const missed = empty?.isActive() ? null : undefined;
  return query?.state.data?.version ?? missed;
}

/** A copy as the ask brought it, put in the place of the one held, here and in the browser. False where
 * its data is not what this app reads. */
function brought(client: QueryClient, name: CopyName, { version, data }: Brought) {
  const { kind } = copyPartsOf(name);
  const read = COPIES[kind].schema.safeParse(data);
  if (!read.success) return false;
  client.setQueryData(keyOf(name), withList(kind, { version, ...read.data }));
  void persisters.get(client)?.of(name).persist(client);
  return true;
}
type Brought = NonNullable<CopiesReply['moved'][CopyName]>;

/** What an ask needs of a page. */
type Asker = Pick<PageProps, 'api' | 'onSignedOut'> & Partial<Pick<PageProps, 'onForbidden'>>;

/** One ask about the copies of `names` (no more than one call names, `HELD_COPIES_MAX`), each at the version
 * held: those that moved are put in their place, the others are as good as checked now, and a failure marks
 * each copy's last check failed. A copy that changed while the ask was out was not asked about, and is left
 * to the next. Gives who the person is now and the back end's build, which the minute's ask hands on. */
async function askAbout(client: QueryClient, page: Asker, names: readonly CopyName[]) {
  const held: HeldCopies = Object.fromEntries(names.map((name) => [name, askedAt(client, name)]));
  const before = new Map(names.map((name) => [name, writesOf(client, name)]));
  const { moved, user, build, missed } = await page.api
    .checkCopies(held)
    .catch((error: unknown): Partial<CopiesChecked> => ({
      missed: { names: [...names], error: error as Error },
    }));
  if (missed) refusal(missed.error, page);
  const failed = (name: CopyName, error: Error) => {
    // (A copy whose version has just been read is in the cache.)
    const query = client.getQueryCache().find({ queryKey: keyOf(name), exact: true })!;
    query.setState({ status: 'error', error });
  };
  for (const name of names) {
    // (A blank version stays blank through a write of the page's own, so the writes are counted too.)
    const overlapped = writesOf(client, name) !== before.get(name);
    if (overlapped || askedAt(client, name) !== held[name]) continue;
    const copy = moved?.[name];
    if (missed?.names.includes(name)) failed(name, missed.error);
    else if (!copy) {
      client.setQueryData(keyOf(name), (same: unknown) => same, { updatedAt: Date.now() });
    } else if (!brought(client, name, copy)) failed(name, new ApiError(null));
  }
  return { user, build };
}

/**
 * The app's one ask, alive while someone is signed in: every minute while the page is shown and the
 * device online, and at once when it is shown again a minute or more after the last, one read brings
 * those of the copies held here that moved; any other is as good as checked now. It names the lists, the
 * days of the last week and the older days that may still change (`MAY_CHANGE`), and never more than a call
 * may name. A failed ask leaves the copies it did not bring drawn and marks their last check failed.
 * A copy that changed while the ask was out was not asked about, and is left to the next.
 * Each answer says who the person is now too, which `onUser` takes: what they may no longer see stops
 * being drawn, whichever copies the device holds. The back end's build comes with it, which `onBuild` takes.
 */
export function useCopiesAsk(
  page: PageProps,
  onUser: (user: UserView) => void,
  onBuild?: (build: string) => void,
) {
  const client = useQueryClient();
  useQuery({
    queryKey: ['copies-ask'],
    staleTime: CHECK_EVERY_MS,
    refetchInterval: CHECK_EVERY_MS,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    queryFn: async () => {
      // The app has just read who the person is, which kept them signed in as an opening does.
      if (!openedAt.has(client)) openedAt.set(client, Date.now());
      const names = askedAbout(client, page.today())
        .filter((name) => askedAt(client, name) !== undefined)
        .slice(0, HELD_COPIES_MAX);
      if (names.length === 0) return null;
      const { user, build } = await askAbout(client, page, names);
      if (user) onUser(user);
      if (build !== undefined) onBuild?.(build);
      return null;
    },
  });
}

/** One copy's query, for a page that draws it: the data held at once, a check beside it where the last is
 * a minute old. A page with no age line (`every`) checks at each open, whatever the age of the copy, and so
 * does any once no opening has read a copy for long. */
const copyQuery = <N extends CopyName>(
  client: QueryClient,
  name: N,
  page: PageProps,
  every: boolean,
) => ({
  queryKey: keyOf(name),
  staleTime: CHECK_EVERY_MS,
  refetchOnMount: every || renewIsDue(client) ? ('always' as const) : true,
  // A first read that failed is asked again by a page that opens with nobody drawing the copy, never by a part
  // drawn beside one that does: the read would leave that one loading, which takes the part away, without end.
  retryOnMount: (query: { getObserversCount: () => number }) => query.getObserversCount() <= 1,
  queryFn: () => readCopy(client, name, page),
});

/** The orders of every day the page holds already, newest first; it asks for nothing. */
export const ordersHeld = (client: QueryClient): OrderDoc[] =>
  client
    .getQueriesData<CopyData['orders']>({ queryKey: COPIES.orders.key })
    .flatMap(([, data]) => data?.records ?? [])
    .sort(COPIES.orders.order);

/** Says which days a page draws, the first the last to leave the browser (`DAYS_KEPT`). */
function useDrawn(client: QueryClient, names: readonly CopyName[]) {
  const drawn = names.join(' ');
  useEffect(() => {
    if (drawn === '') return;
    void persisters.get(client)?.drawn(drawn.split(' ') as CopyName[]);
  }, [client, drawn]);
}

/**
 * One copy as one load of a page: the last data at once, a check beside it where the last is a minute
 * old; the app's own ask (`useCopiesAsk`) keeps it current from then on. "No change" still renews the
 * time of the last check. A page that shows no age asks `every` to check at each open. With `enabled` false
 * (a copy the person may not see) nothing is asked and nothing is drawn.
 */
export function useCopy<N extends CopyName>(
  name: N,
  page: PageProps,
  { every = false, enabled = true }: { every?: boolean; enabled?: boolean } = {},
) {
  const client = useQueryClient();
  useDrawn(client, enabled ? [name] : []);
  const query = useQuery({ ...copyQuery(client, name, page, every), enabled });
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
    /** The first read is held back for want of a network: it starts when the line is back. */
    paused: query.fetchStatus === 'paused',
    /** Checks now, whatever the age of the copy; ends when the check does. */
    check: () => query.refetch(),
    /** Checks now and does not wait for it. */
    refresh: () => void query.refetch(),
    /** Empties the copy and reads it again, as a first visit: a failed first read tried again. */
    reload: () => void client.resetQueries({ queryKey: keyOf(name), exact: true }),
  };
}

/** The state of a page that draws several copies: ready once each is, failed once one is, else loading. A
 * page that says a day is closed or open is not drawn on the deliveries alone. */
export const together = (...states: ('loading' | 'failed' | 'ready')[]) =>
  states.every((state) => state === 'ready')
    ? ('ready' as const)
    : states.includes('failed')
      ? ('failed' as const)
      : ('loading' as const);

/** Several days of one list read side by side, as `useCopy` reads one. `held` has each day's copy in its
 * place, none for one not read yet or that could not be, for a page that draws what it has; `missed` says
 * which of them could not be. Ready once each day has answered and one at least is held, with `failed`
 * where a read failed; failed itself only where not one is held. */
export function useCopies<N extends CopyName>(
  names: readonly N[],
  page: PageProps,
  { every = false }: { every?: boolean } = {},
) {
  const client = useQueryClient();
  useDrawn(client, names);
  const queries = useQueries({
    queries: names.map((name) => copyQuery(client, name, page, every)),
  });
  const missed = queries.map((query) => query.isError && !query.data);
  const answered = queries.every(({ data }, at) => data || missed[at]);
  return {
    status: !answered
      ? ('loading' as const)
      : missed.includes(false) || names.length === 0
        ? ('ready' as const)
        : ('failed' as const),
    held: queries.map((query): CopyData[KindOf<N>] | undefined => query.data),
    missed,
    /** A check of one of the days failed, whatever is held. */
    failed: queries.some((query) => query.isError),
    /** A check of a day held failed: the copy drawn for it is the one before. */
    heldFailed: queries.some((query) => query.isError && query.data !== undefined),
    /** A day could not be read and none is held for it: nothing of it is drawn. */
    dayMissed: missed.includes(true),
    /** A first read is held back for want of a network: it starts when the line is back. */
    paused: queries.some((query) => query.fetchStatus === 'paused'),
    refresh: () => queries.forEach((query) => void query.refetch()),
    reload: () => {
      for (const name of names) void client.resetQueries({ queryKey: keyOf(name), exact: true });
    },
  };
}

/** Whether a copy was last checked a minute ago or more. */
const checkedBefore = (checkedAt: number) => Date.now() - checkedAt >= CHECK_EVERY_MS;

/** The lists filed by the day they were made whose last days a page reads together, and the days it reads for a
 * day it is drawn for, the newest first. A kind to come adds its window here and its noun to `madeDays.noun` in both languages, which the typed words
 * hold. */
const MADE_WINDOW = {
  deliveries: madeDaysFor,
} as const satisfies Partial<Record<DayCopy, (day: string, today: string, to: string) => string[]>>;
export type MadeKind = keyof typeof MADE_WINDOW;

/** How many days a page asks together: the next batch is asked once every day of the last is held. */
export const DAYS_A_BATCH = 5;

/** The lists of one kind filed by the day they were made, read for a day a page draws: the window of
 * `MADE_WINDOW`, the `MADE_DAYS` that end today (and one day more, as the server's date may be a day on) or `SEND_BEHIND_DAYS`
 * after the day, `DAYS_A_BATCH` days at a time, the newest first, each batch once every day of the one before is
 * held. What the device keeps of those days is read first, all together, and put into the app's memory in one
 * go with the time each was last checked (`restore`); only then do the reads start, for the days not held, `DAYS_A_BATCH`
 * missing days a batch. The days held and not checked in the last minute, or checked before they were over, are
 * checked at the opening in one ask, never one call each. A day that cannot be read stops the reading there, and
 * the minute's ask tries it by itself.
 * It gives the records of every day held, whatever is missing between (`docs`, each with its version), and says
 * how far: `readFrom` is the oldest day read from the newest without a gap, none where the newest is missing, and
 * `whole` that every day of the window is held. A page draws no sum, no count and no "there is none" until it is
 * whole, and says how far it has read. */
export function useMadeDays<K extends MadeKind>(
  kind: K,
  day: string,
  page: PageProps,
  to: string = day,
  { enabled = true }: { enabled?: boolean } = {},
) {
  const client = useQueryClient();
  // A page that is not shown the list reads none of its days (`enabled` false): nothing is asked, nothing drawn.
  const days = enabled ? MADE_WINDOW[kind](day, addDays(page.today(), 1), to) : [];
  const names = days.map((made) => dayCopy(kind, made));
  const windowKey = days.join(' ');
  // What the device keeps of these days is read all together and put into the app's memory in one go, with the
  // time each was last checked, before any day is read: so the days come back at once, none by itself.
  const [restored, setRestored] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    const go = () => {
      if (live) setRestored(windowKey);
    };
    // (the reading goes on whatever the device's store did)
    void (
      persisters.get(client)?.restore(kind, windowKey.split(' '), client) ?? Promise.resolve()
    ).then(go, go);
    return () => {
      live = false;
    };
  }, [client, kind, windowKey]);
  const isHeld = (at: number) => client.getQueryData(keyOf(names[at])) !== undefined;
  // The days asked, from the newest: the next batch is the next five days not held, asked once every day before is.
  const batch = useRef({ window: windowKey, end: 0 });
  if (batch.current.window !== windowKey) batch.current = { window: windowKey, end: 0 };
  if (restored === windowKey) {
    while (
      batch.current.end < days.length &&
      days.slice(0, batch.current.end).every((_, at) => isHeld(at))
    ) {
      let missing = 0;
      let to = batch.current.end;
      for (; to < days.length && missing < DAYS_A_BATCH; to += 1) if (!isHeld(to)) missing += 1;
      batch.current.end = to;
    }
  }
  /** The days a page draws or reads: those asked, and any other that is held. */
  const asking = restored === windowKey;
  const seen = days.flatMap((_, at) =>
    (asking && at < batch.current.end) || isHeld(at) ? [at] : [],
  );
  useDrawn(
    client,
    seen.map((at) => names[at]),
  );
  const queries = useQueries({
    queries: seen.map((at) => ({
      ...copyQuery(client, names[at], page, false),
      refetchOnMount: false,
    })),
  });
  /** What each day of the window holds, none for a day not held. */
  const held = days.map((_, at) => queries[seen.indexOf(at)]?.data);
  const gap = held.findIndex((data) => data === undefined);
  /** How many days from the newest are held with none missing between. */
  const read = gap === -1 ? days.length : gap;
  const whole = read === days.length;
  const drawn = held.some((data) => data !== undefined);

  // Held days not checked in the last minute, or checked before they were over, are checked together once, as the
  // page opens (each day once, when it is first seen held).
  const opened = useRef(new Set<string>());
  useEffect(() => {
    const late: CopyName[] = [];
    for (const [at, name] of seen.map((one) => [one, names[one]] as const)) {
      const query = queries[seen.indexOf(at)];
      if (held[at] === undefined || opened.current.has(name)) continue;
      opened.current.add(name);
      if (
        checkedBefore(query.dataUpdatedAt) ||
        endedSince(days[at], query.dataUpdatedAt, page.today())
      ) {
        late.push(name);
      }
    }
    if (late.length > 0) void askSome(client, page, late);
  });

  const failedAt = (at: number) =>
    queries[seen.indexOf(at)]?.isError === true && held[at] === undefined;
  const failedDays = seen.filter(failedAt);
  const retry = () => {
    for (const at of failedDays) void queries[seen.indexOf(at)].refetch();
  };
  const stopped = !whole && failedDays.length > 0;
  const readFrom = read > 0 ? days[read - 1] : null;
  return {
    /** Ready once a day is held, failed where none is and one could not be read, else loading. */
    status: drawn
      ? ('ready' as const)
      : failedDays.length > 0
        ? ('failed' as const)
        : ('loading' as const),
    /** Every day of the window is held. */
    whole,
    /** The reading stopped at a day it could not read. */
    stopped,
    /** What the line over the list says (`MadeDays`): how far the list is read without a gap (none before the newest
     * day is), the days it covers, and the press that tries again. */
    line: {
      kind,
      readFrom,
      to: days[0] < page.today() ? days[0] : page.today(),
      whole,
      stopped,
      onRetry: retry,
    },
    /** The days held, each with its version, whatever is missing between them. */
    docs: held.flatMap((data) => data?.records ?? []) as CopyData[K]['records'],
    /** A check of a day held failed: the copy drawn for it is the one before. */
    checkFailed: queries.some((query) => query.isError && query.data !== undefined),
    /** Tries the days that could not be read again. */
    retry,
    /** Checks the days held now, whatever their age, in one ask, and tries again those that failed; ends when
     * both do. */
    check: async () => {
      const there = seen.filter((at) => held[at] !== undefined).map((at) => names[at]);
      await Promise.all([
        askSome(client, page, there),
        ...failedDays.map((at) => queries[seen.indexOf(at)].refetch()),
      ]);
    },
    reload: () => {
      for (const name of names) void client.resetQueries({ queryKey: keyOf(name), exact: true });
    },
  };
}

/** The copies of these names asked about at once, as many as a call may name a time, each at its version held. */
async function askSome(client: QueryClient, page: Asker, names: readonly CopyName[]) {
  const held = names.filter((name) => askedAt(client, name) !== undefined);
  for (let at = 0; at < held.length; at += HELD_COPIES_MAX) {
    await askAbout(client, page, held.slice(at, at + HELD_COPIES_MAX));
  }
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

/** The id of a doc's record. */
const idOf = <K extends CopyKind>(kind: K, doc: Doc[K]) =>
  (COPIES[kind] as unknown as { recordOf: (doc: Doc[K]) => { id: string } }).recordOf(doc).id;

/** A write of the page's own, put into the copy as its answer says: the record of this id goes and
 * `doc`, none for a delete, comes in its place, with the time of the last check left as it was. A copy
 * held at the version the write found (`moved`) is then at the one it left. Any other lacks what others
 * wrote meanwhile, or is put a record no answer gives a version for: its version goes blank, so the
 * next check brings the whole of it. A copy not held has nothing to put it in. */
function written<N extends CopyName>(
  client: QueryClient,
  name: N,
  id: string,
  doc: Doc[KindOf<N>] | null,
  moved: CopyMoved | null,
) {
  const kind = copyPartsOf(name).kind as KindOf<N>;
  const key = keyOf(name);
  const checked = client.getQueryState(key)?.dataUpdatedAt;
  countWrite(client, name);
  client.setQueryData<CopyData[KindOf<N>]>(
    key,
    (held) =>
      held && {
        ...withList(kind, held, (docs) => [
          ...docs.filter((one) => idOf(kind, one) !== id),
          ...(doc ? [doc] : []),
        ]),
        version: moved ? versionAfter(held.version, moved) : '',
      },
    checked === undefined ? undefined : { updatedAt: checked },
  );
  void persisters.get(client)?.of(name).persist(client);
}

/** A record as a write answered it, or as a refusal carried it, put into the copy. */
export function putDoc<N extends CopyName>(
  client: QueryClient,
  name: N,
  doc: Doc[KindOf<N>],
  moved: CopyMoved | null = null,
) {
  written(client, name, idOf(copyPartsOf(name).kind as KindOf<N>, doc), doc, moved);
}

/** A person as a change to them answered, put into the staff's copy with how it moved their list. */
export const putPerson = (client: QueryClient, { copy, ...doc }: SavedEmployee) =>
  putDoc(client, 'staff', doc, copy);

/** An order as an act on it answered, put into its day's copy. The request the act wrote goes into its
 * own day's first, so that no order is ever drawn naming one its day lacks. */
export function putOrder(client: QueryClient, { copy, request, ...doc }: SavedOrder) {
  if (request) {
    const { copy: moved, ...made } = request;
    putDoc(client, dayCopy('deliveries', madeOn(made.record.id) as string), made, moved);
  }
  putDoc(client, dayCopy('orders', doc.record.day), doc, copy);
}

/** A delivery request as an act on it answered, put into its day's copy, and the order the act wrote
 * after it into its own. */
export function putDelivery(client: QueryClient, { copy, order, ...doc }: SavedDelivery) {
  putDoc(client, dayCopy('deliveries', madeOn(doc.record.id) as string), doc, copy);
  if (order) putOrder(client, { ...order, request: null });
}

/** Their newer delivery, as a refusal or a call carried it, put into its day's copy. */
export const showDelivery = (client: QueryClient, doc: DeliveryDoc) =>
  putDoc(client, dayCopy('deliveries', madeOn(doc.record.id) as string), doc);

/** A record the page deleted, taken out of the copy, so no page draws itself with it. */
export function dropDoc(
  client: QueryClient,
  name: CopyName,
  id: string,
  moved: CopyMoved | null = null,
) {
  written(client, name, id, null, moved);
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

/** A store whose failures are nothing: a read that fails finds nothing kept, a write or a removal that fails keeps
 * nothing, and the keys of one that cannot say are none. The copies are a help and never the data, so a device whose
 * storage refuses (private mode, a full disk, a store that will not open) costs the person no word. */
function tolerant(kv: KeyValue): KeyValue {
  return {
    get: async (key) => await Promise.resolve(kv.get(key)).catch(() => undefined),
    set: async (key, value) => await Promise.resolve(kv.set(key, value)).catch(() => undefined),
    del: async (key) => await Promise.resolve(kv.del(key)).catch(() => undefined),
    keys: async () => await Promise.resolve(kv.keys()).catch(() => []),
  };
}

/** Raised when the envelope round a copy changes, never for a record: a record's own form is its
 * `schemaVersion`, and a copy kept in an older one is migrated as it is read (`deserialize`). A copy of
 * another format is no copy. */
const FORMAT = '4';
const STORED = 'copy/';

/** The most days of delivery a list may be asked for at once, counting both ends. */
export const MOST_DAYS = 31;

/** How many days of each list kept by day the browser keeps: the ones drawn last. The deliveries keep the days a
 * page reads, up to `MOST_DAYS` of delivery days wholly past a month (`MADE_DAYS + MOST_DAYS - 1`), and ten more that
 * were opened by hand; the others, the days of five weeks. One entry a kind, or a kind to come does not compile. */
export const DAYS_KEPT: Record<DayCopy, number> = {
  orders: 35,
  deliveries: MADE_DAYS + MOST_DAYS - 1 + 10,
  'closed-days': 35,
};

/** Whether a copy's version says it was read to the person as empty, or in part (`withheldVersion`). */
const readAsEmpty = (version: string) => version.endsWith(`.${WITHHELD_MARK}`);

/** Whether the person is sent only a part of this copy (`sentInPart`); nobody known is sent it whole. */
const inPart = (name: CopyName | CopyKind, user: UserView | null): user is UserView =>
  user !== null && sentInPart(name) && !copySentTo(name, user);

/** A copy held, as far as the person is sent it: one they are sent in part is cut to their part, as the server cuts it
 * (`partSent`), under the version the server tells that part by, so that the next ask finds it unmoved and no day is
 * read again. One cut already stays as it is. */
function cutFor<Copy extends { version: string }>(
  name: CopyName | CopyKind,
  user: UserView | null,
  copy: Copy,
): Copy {
  if (!inPart(name, user) || readAsEmpty(copy.version)) return copy;
  return { ...partSent(name, copy, user), version: withheldVersion(copy.version) };
}

/** How a copy kept as text is read back: by the shared schema of its kind, one that does not read is an error, which
 * the persister takes for no copy; and cut to the person's part (`cutFor`) as `viewer` says who they are. */
function deserializerOf(kind: CopyKind, viewer: () => UserView | null) {
  const { schema } = COPIES[kind];
  return (stored: string) => {
    const held = JSON.parse(stored) as PersistedQuery;
    const { version, ...data } = held.state.data as { version: string };
    if (typeof version !== 'string') throw new Error('a copy has a version');
    const read = cutFor(kind, viewer(), { version, ...schema.parse(data) });
    return { ...held, state: { ...held.state, data: read } };
  };
}

/** Whether a staff copy's version says it came without the personal items (`personalVersion`). Any
 * other may hold them: one from before the mark, one whose version a write of the page's own left blank. */
const withoutItems = (version: string) => version.endsWith(`.${PERSONAL_MARK}`);

/** The version of a copy as it is kept; blank for one that does not read so far. */
function keptVersion(stored: string) {
  try {
    const { state } = JSON.parse(stored) as { state: { data: { version: string } } };
    return state.data.version;
  } catch {
    return '';
  }
}

/** The kinds of list a right may keep from a person (`COPY_RIGHTS`): one kept whole is one copy, of one kept by
 * day every day is a copy of its own. */
const BY_RIGHT = Object.keys(COPY_RIGHTS) as (keyof typeof COPY_RIGHTS)[];
const byDay = (kind: CopyKind): kind is DayCopy => (DAY_COPIES as readonly string[]).includes(kind);

/** Whether a kept copy may stay for this person, and be read. The staff's, for one not sent the personal items,
 * only without them. A list a right may keep from a person (`COPY_RIGHTS`), only for one it is sent to, and never one
 * kept while it was read to them as empty or in part: a right given back would draw a part of the list as the whole.
 * A list they are sent in part stays, and is cut as it is read (`cutFor`). */
function mayStay(name: CopyName, user: UserView, stored: string) {
  if (name === 'staff') return personalSentTo(user) || withoutItems(keptVersion(stored));
  if (inPart(name, user)) return true;
  return (
    copySentTo(name, user) &&
    !(copyPartsOf(name).kind in COPY_RIGHTS && readAsEmpty(keptVersion(stored)))
  );
}

/** One copy kept for one company and one session, under its name in their `home`, the one place the
 * query's own key lands. A stored copy this person may not keep (`mayHold`) is removed as it is
 * read, and is none. */
function copyPersister(
  kv: KeyValue,
  home: () => Promise<string>,
  name: CopyName,
  mayKeep: () => Promise<boolean>,
  mayHold: (stored: string) => boolean,
  mayWrite: () => boolean,
  viewer: () => UserView | null,
) {
  const place = async () => `${await home()}${name}`;
  const getItem = async () => {
    const at = await place();
    const stored = await kv.get(at);
    if (stored === undefined || mayHold(stored)) return stored;
    await kv.del(at);
    return undefined;
  };
  const persister = createQueryPersister<string>({
    storage: {
      getItem,
      setItem: async (_key, value) => {
        if ((await mayKeep()) && mayWrite()) await kv.set(await place(), value);
      },
      removeItem: async () => {
        await kv.del(await place());
      },
    },
    // A copy is checked on every open anyway, so it is kept until replaced: the default of a day
    // would drop what a long weekend left, and Monday would open on a spinner.
    maxAge: Infinity,
    buster: FORMAT,
    // A copy whose data the shared schema refuses is no copy: the persister drops it. What the schema
    // gives is what is drawn: a copy kept in an older form is migrated here, and one a newer release
    // kept keeps its unknown fields.
    deserialize: deserializerOf(copyPartsOf(name).kind, viewer),
  });
  return {
    persisterFn: persister.persisterFn,
    persist: (client: QueryClient) => persister.persistQueryByKey(keyOf(name), client),
    /** A stored copy this person may not keep leaves the browser now, whether or not a page reads it. */
    sweep: async () => {
      await getItem();
    },
    /** This session's copy removed from the browser. */
    clear: async () => {
      await kv.del(await place());
    },
  };
}

/** The copies one company and one session keep in the browser: under the company's code and a short hash
 * of the session's handle (never the handle), a persister a copy, made as it is asked for. */
export function copyPersisters(store: KeyValue, code: string, handle: string) {
  const kv = tolerant(store);
  const session = { ended: false };
  /** Who the person is, as last said (`sends`); null while nobody is known, when all held stays. */
  let viewer: UserView | null = null;
  const mayHold = (name: CopyName) => (stored: string) =>
    viewer === null || mayStay(name, viewer, stored);
  /** Nothing is written of a list the person is not sent; one sent in part is kept as they are sent it. */
  const mayWrite = (name: CopyName) => () =>
    viewer === null || sentInPart(name) || copySentTo(name, viewer);
  /** The last of the days drawn being written down. */
  let last = Promise.resolve();
  /** The days of each list that stay in the browser, once a page has drawn one. */
  const staying: Partial<Record<DayCopy, readonly string[]>> = {};
  /** A session that has ended keeps nothing: a check still out when the person signed out ends later. Nor
   * is a day kept that is past the `DAYS_KEPT` of its kind drawn last, though a page draws more at once: what was drawn
   * is written down first. */
  const mayKeep = async (name: CopyName) => {
    await last;
    const { kind, day } = copyPartsOf(name);
    return !session.ended && (day === undefined || staying[kind]?.includes(day) !== false);
  };
  const home = async () => `${STORED}${code}/${(await sha256Hex(handle)).slice(0, 16)}/`;
  const made = new Map<CopyName, ReturnType<typeof copyPersister>>();
  const of = (name: CopyName) => {
    const one =
      made.get(name) ??
      copyPersister(
        kv,
        home,
        name,
        () => mayKeep(name),
        mayHold(name),
        mayWrite(name),
        () => viewer,
      );
    made.set(name, one);
    return one;
  };
  /** One list's days drawn, the last drawn first: beside its days, the order they leave in. */
  async function drawnOf(kind: DayCopy, days: string[]) {
    const order = `${await home()}${kind}`;
    const before = ((await kv.get(order)) ?? '').split(' ').filter((day) => day !== '');
    const kept = [...new Set([...days, ...before])].slice(0, DAYS_KEPT[kind]);
    if (session.ended) return;
    staying[kind] = kept;
    await kv.set(order, kept.join(' '));
    for (const key of await kv.keys()) {
      const day = key.startsWith(`${order}/`) ? key.slice(order.length + 1) : null;
      if (day !== null && !kept.includes(day)) await kv.del(key);
    }
  }
  return {
    of,
    /** Says who the person is: from now on no kept copy they may not keep (`mayStay`) is read for them. */
    sends: (user: UserView | null) => {
      viewer = user;
    },
    /** The copies of these days of a list, as the device keeps them, put into the app's memory in one go, each with
     * the time it was last checked: all are read together first, and put in with no wait between, so that no
     * page draws them one by one and none is checked by the library on the way back (its own check at a copy's
     * restoring is a call a copy). A day the app already holds is left as it is; a copy of another `FORMAT`, or
     * one that no longer reads, is dropped as the library drops it. A session that has ended restores nothing. */
    restore: async (kind: DayCopy, days: readonly string[], client: QueryClient) => {
      const read = deserializerOf(kind, () => viewer);
      const place = await home();
      const stored = await Promise.all(
        days.map(async (day) => ({ day, text: await kv.get(`${place}${dayCopy(kind, day)}`) })),
      );
      const dropped: string[] = [];
      for (const { day, text } of stored) {
        const name = dayCopy(kind, day);
        if (text === undefined || session.ended || client.getQueryData(keyOf(name)) !== undefined) {
          continue;
        }
        let copy: PersistedQuery | null = null;
        try {
          const found = read(text);
          if (
            mayHold(name)(text) &&
            found.buster === FORMAT &&
            Number.isFinite(found.state.dataUpdatedAt)
          )
            copy = found;
        } catch {
          // a copy that no longer reads is no copy
        }
        if (copy === null) dropped.push(`${place}${name}`);
        else {
          client.setQueryData(keyOf(name), copy.state.data, {
            updatedAt: copy.state.dataUpdatedAt,
          });
        }
      }
      for (const key of dropped) await kv.del(key);
    },
    /** Every day of one list this session keeps leaves the browser, whether or not a page reads it. */
    clearDays: async (kind: DayCopy) => {
      const prefix = `${await home()}${kind}/`;
      for (const key of await kv.keys()) if (key.startsWith(prefix)) await kv.del(key);
    },
    /** A copy held, as far as the person said last (`sends`) is sent it (`cutFor`). */
    cut: <Copy extends { version: string }>(name: CopyName | CopyKind, copy: Copy) =>
      cutFor(name, viewer, copy),
    /** Every day of one list this session keeps is cut to the person's part (`cutFor`), whether or not a page reads
     * it; one that does not read leaves. */
    cutDays: async (kind: DayCopy) => {
      const prefix = `${await home()}${kind}/`;
      for (const key of await kv.keys()) {
        const text = key.startsWith(prefix) ? await kv.get(key) : undefined;
        if (text === undefined) continue;
        try {
          const found = JSON.parse(text) as PersistedQuery;
          const data = found.state.data as { version: string };
          const cut = cutFor(kind, viewer, data);
          if (cut !== data && !session.ended) {
            await kv.set(key, JSON.stringify({ ...found, state: { ...found.state, data: cut } }));
          }
        } catch {
          await kv.del(key);
        }
      }
    },
    /** The session these were made for is over: nothing is kept from now on. */
    end: () => {
      session.ended = true;
    },
    /** A page draws these copies: the days among them are the last to leave the browser, and those past
     * the `DAYS_KEPT` drawn last leave it. One call at a time, since each reads what the one before
     * wrote. A browser that keeps nothing has nothing to leave. */
    drawn: (names: readonly CopyName[]) => {
      for (const kind of DAY_COPIES) {
        const days = names.flatMap((name) => {
          const at = copyPartsOf(name);
          return at.kind === kind ? [at.day] : [];
        });
        if (days.length > 0) last = last.then(() => drawnOf(kind, days));
      }
      return last;
    },
  };
}
export type CopyPersisters = ReturnType<typeof copyPersisters>;

/** Every copy this browser holds, any company's, any session's: signing in or out leaves none. */
export async function clearCopies(kv: KeyValue | undefined) {
  if (!kv) return;
  const store = tolerant(kv);
  for (const key of await store.keys()) {
    if (key.startsWith(STORED)) await store.del(key);
  }
}

const persisters = new WeakMap<QueryClient, CopyPersisters>();

/** Keeps this app's copies in the browser: each copy's query, through its `persister`. */
export function persistCopies(client: QueryClient, kept: CopyPersisters) {
  // The persisters of an earlier session end with it.
  const old = persisters.get(client);
  if (old !== kept) old?.end();
  persisters.set(client, kept);
  for (const name of LIST_COPIES) {
    client.setQueryDefaults(keyOf(name), { persister: kept.of(name).persisterFn });
  }
  for (const kind of DAY_COPIES) {
    const persister: ReturnType<CopyPersisters['of']>['persisterFn'] = (read, context, query) =>
      kept.of(dayCopy(kind, query.queryKey[1] as string)).persisterFn(read, context, query);
    client.setQueryDefaults(COPIES[kind].key, { persister });
  }
}

/** A person who is not sent the personal items keeps no staff copy that may hold them, from before a
 * release or before the right was taken away: it leaves the browser as soon as who they are is known,
 * with no page reading the staff, and one held in memory too, so that no write of the page's own keeps it
 * again. The next page that needs the staff reads it anew. A copy already without the items stays.
 * A list a right keeps from them (`COPY_RIGHTS`) leaves both the same way, whatever it holds, of a list kept by
 * day every day. A list they are sent in part is not dropped: every day held is cut to their part, here and in the
 * browser, and none is read again.
 * Where a right to a list moves with the app open, no read or ask begun before lands after it (`overtake`). A copy
 * held in memory as it was read to them empty or in part leaves once they are sent the list, so that no page draws
 * it as the whole. The copies a page draws that are left with nothing are asked together, in as few calls as name
 * them (`askSome`); any other is read when a page opens it. */
export function usePersonalKept(
  kept: CopyPersisters | null,
  user: UserView | null,
  api: PageProps['api'],
) {
  const client = useQueryClient();
  const sent = !user || personalSentTo(user);
  /** The lists not sent to the person, as words, so that an answer naming the same rights drops nothing again. */
  const withheld = user
    ? BY_RIGHT.filter((kind) => !copySentTo(kind, user) && !sentInPart(kind)).join(' ')
    : '';
  /** The lists sent to the person in part. */
  const parted = user ? BY_RIGHT.filter((kind) => inPart(kind, user)).join(' ') : '';
  /** How much of each list a right may keep from a person they are sent, in the order of `BY_RIGHT`. */
  const sight = user
    ? BY_RIGHT.map((kind) =>
        copySentTo(kind, user) ? 'whole' : inPart(kind, user) ? 'part' : 'none',
      ).join(' ')
    : '';
  const seen = useRef(sight);
  // Said while drawing, as the persisters are set: a page's own read starts before any effect here.
  kept?.sends(user);
  // Before the lists below are dropped or cut: a read cancelled here goes back to what was held, which they then take.
  useEffect(() => {
    const before = seen.current;
    seen.current = sight;
    if (!kept || before === '' || sight === '') return;
    const was = before.split(' ');
    const is = sight.split(' ');
    const moved = BY_RIGHT.map((kind, at) => ({ kind, now: is[at], moved: was[at] !== is[at] }));
    const drawn: CopyName[] = [];
    for (const { kind, now } of moved.filter((one) => one.moved)) {
      for (const { query, name } of overtake(client, kind)) {
        // one they are no longer sent at all is dropped below, and read again where it is drawn
        if (now === 'none') continue;
        const version = (query.state.data as { version: string } | undefined)?.version;
        if (now === 'whole' && readAsEmpty(version ?? '')) query.reset();
        // (one that could not be read says so already, and is the minute's ask's)
        const { data, status } = query.state;
        if (data === undefined && status !== 'error' && query.isActive()) drawn.push(name);
      }
    }
    // (a sign-out the answer asks for is the next read's to say: there is no page here)
    void askSome(client, { api, onSignedOut: () => undefined }, drawn);
  }, [client, kept, sight, api]);
  useEffect(() => {
    if (!kept || withheld === '') return;
    for (const kind of withheld.split(' ') as (keyof typeof COPY_RIGHTS)[]) {
      void (byDay(kind) ? dropDays(client, kind) : dropCopy(client, kind));
    }
  }, [client, kept, withheld]);
  useEffect(() => {
    if (!kept || parted === '') return;
    for (const kind of parted.split(' ') as DayCopy[]) cutDays(client, kept, kind);
  }, [client, kept, parted]);
  useEffect(() => {
    if (!kept || sent) return;
    const held = client.getQueryData<CopyData['staff']>(COPIES.staff.key);
    if (!held) void kept.of('staff').sweep();
    else if (!withoutItems(held.version)) void dropCopy(client, 'staff');
  }, [client, kept, sent]);
}

/** The right to a list of this kind moved: each read of it still out is cancelled, so that its answer, given under the
 * old right, lands nowhere, and each ask still out about it is passed over, as after a write. Gives its copies. */
function overtake(client: QueryClient, kind: (typeof BY_RIGHT)[number]) {
  const queryKey = COPIES[kind].key;
  const copies = client
    .getQueryCache()
    .findAll({ queryKey })
    .map((query) => ({
      query,
      name: byDay(kind) ? dayCopy(kind, query.queryKey[1] as string) : kind,
    }));
  for (const { name } of copies) countWrite(client, name);
  void client.cancelQueries({ queryKey });
  return copies;
}

/** Every day of a list emptied, here and in the browser, as `dropCopy` empties one copy. */
async function dropDays(client: QueryClient, kind: DayCopy) {
  const stored = persisters.get(client)?.clearDays(kind);
  await client.resetQueries({ queryKey: COPIES[kind].key });
  await stored;
}

/** Every day of a list cut to the person's part, here and in the browser, each as checked when it was. */
function cutDays(client: QueryClient, kept: CopyPersisters, kind: DayCopy) {
  void kept.cutDays(kind);
  for (const query of client.getQueryCache().findAll({ queryKey: COPIES[kind].key })) {
    const held = query.state.data as CopyData[DayCopy] | undefined;
    if (held === undefined) continue;
    const cut = kept.cut(kind, held);
    if (cut !== held) {
      client.setQueryData(query.queryKey, cut, { updatedAt: query.state.dataUpdatedAt });
    }
  }
}

/** The session's copies are over: nothing more is kept in the browser, whatever call is still out. */
export function endCopies(client: QueryClient) {
  persisters.get(client)?.end();
}

/** A copy emptied, here and in the browser, by a write elsewhere that changes what it holds: the
 * next page that opens has nothing to draw and reads it whole, whatever the age of what was held. */
export async function dropCopy(client: QueryClient, name: CopyName) {
  const stored = persisters.get(client)?.of(name).clear();
  await client.resetQueries({ queryKey: keyOf(name), exact: true });
  await stored;
}
