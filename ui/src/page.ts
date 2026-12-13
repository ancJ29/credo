import type { ClientListItem, UserView } from '@credo/shared';
import {
  hashKey,
  type QueryKey,
  useQueries,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useEffect } from 'react';
import { type Api, ApiError } from './api';
import type { ColumnWidths } from './device';
import type { ListKeep } from './listKeep';

/** What every page of the staff area is given. */
export type PageProps = {
  api: Api;
  user: UserView;
  onSignedOut: () => void;
  /** A 403 means what the person may do changed: the app reads who they are again. */
  onForbidden: () => void;
  /** The staff's copy moved under this device: the app reads who this person is again. */
  onStaffMoved?: () => void;
  /** Whether credo shows the company its Staff settings group: none where the page is shown without the settings (taken as shown). */
  staffSetupShown?: boolean;
  /** The company's name, which the invitation's message names; none where the page is shown without the settings. */
  company?: string;
  /** The office's day now, `YYYY-MM-DD`: the day a new order is filed under. */
  today: () => string;
  /** A photo chosen or taken, made small enough to send: the browser's canvas on a phone. */
  shrink: (file: File) => Promise<string>;
  /** What the lists remember of their narrowing for this person; none where the page is shown without a device. */
  lists?: ListKeep;
  /** A table's column widths on this device, by the table's name; none where the page is shown without a device. */
  columnWidths?: (table: string) => ColumnWidths;
};

/** What every page of the operator's console is given. */
export type OperatorPageProps = {
  api: Api;
  onSignedOut: () => void;
  /** A table's column widths on this device, by the table's name; none where the page is shown without a device. */
  columnWidths?: (table: string) => ColumnWidths;
};

/** What the form of one client's page is given by `ClientPage`: the client from the list, the record its
 * read answered, `put` to keep a newer one (what a save answered) and `check` to read it again with what is
 * drawn kept (a conflict's reload). */
export type ClientFormProps<Doc> = {
  api: Api;
  client: ClientListItem;
  doc: Doc;
  put: (doc: Doc) => void;
  check: () => Promise<Read<Doc>>;
  onSignedOut: () => void;
};

/** What a check answers: the data it read, or null where the read failed. The caller that needs the newer record takes it from here, and never from the next render. */
export type Read<T> = { data: T } | null;

/** What a refusal needs of its page: a 401 signs out, and a 403, where the page has one to answer,
 * reads who the person is again. */
export type Refusal = Pick<PageProps, 'onSignedOut'> & Partial<Pick<PageProps, 'onForbidden'>>;

/** What a 403 means on a page's own save: the BFF refuses this person the act, whatever the page was
 * doing. Only that. `changePassword` in `api.ts` reads its 403 as the current password being wrong and
 * never throws it, so it does not come here. `newOperatorLink`'s 403 (oneself) is thrown as any other
 * refusal, and the operator-link dialog's `give` passes it through `refusal` with no `onForbidden`: it
 * is answered as `'forbidden'` and does nothing more, the dialog saying the link failed.
 * Reader-held: a predicate is a value, so nothing but review stops another copy of this check. */
function isForbidden(error: unknown) {
  return error instanceof ApiError && error.status === 403;
}

/** A 401: the person is signed out. */
function isSignedOut(error: unknown) {
  return error instanceof ApiError && error.status === 401;
}

/** The two kinds of refusal, the one place that says which errors are one: `refusal` answers them,
 * `useLoad` fails on them even where it holds data, and an import does not look for what landed after one. */
export function isRefused(error: unknown) {
  return isSignedOut(error) || isForbidden(error);
}

/** A refusal is the app's to answer, and names its kind for the page's own outcome, whatever the page was doing: a 401 signs the person out, and a
 * 403 reads `me` again, since what they may do has changed. The redraw replaces this page if it is
 * no longer theirs; if it still is, the page shows its failure and offers another try. */
export function refusal(
  error: unknown,
  { onSignedOut, onForbidden }: Refusal,
): 'signedOut' | 'forbidden' | 'failed' {
  if (isSignedOut(error)) {
    onSignedOut();
    return 'signedOut';
  }
  if (isForbidden(error)) {
    onForbidden?.();
    return 'forbidden';
  }
  return 'failed';
}

/** A page's data as one state, read through the query client under `key`: the key names the read and
 * its arguments (`['employee', id]`), never an object. A page visited again draws the last data at
 * once while the read runs again; `reload` empties the read and runs it again, as a first visit, and `check` runs it again with what is drawn kept (a pull, a conflict's re-read), a failed one leaving `checkFailed`. `again` reads once more each time the window comes back into view (never on a timer, and none while it is away). */
export function useLoad<T>(
  key: QueryKey,
  load: () => Promise<T>,
  page: Refusal,
  { fresh = false, again = false }: { fresh?: boolean; again?: boolean } = {},
): {
  status: 'loading' | 'failed' | 'ready';
  data: T | null;
  /** The last read failed and the data drawn is the one before it. */
  checkFailed: boolean;
  /** Keeps a record a write answered under the read's own key, where the next visit reads it. */
  put: (doc: T) => void;
  reload: () => void;
  /** Reads again with the data drawn kept; ends when the read does, with what it read, or null when it failed (the data drawn is then the one before). The page draws it a moment later: a caller that needs the newer record takes it from this answer. */
  check: () => Promise<Read<T>>;
} {
  const client = useQueryClient();
  const hash = hashKey(key);
  // A read that is no use later, such as one's own passkey challenge, is not kept once its page leaves.
  useEffect(
    () => () => {
      if (fresh) client.removeQueries({ predicate: (held) => held.queryHash === hash });
    },
    [client, fresh, hash],
  );
  const query = useQuery({
    queryKey: key,
    // `again` reads once more each time the window comes back into view, and never while it is away.
    ...(again ? { refetchOnWindowFocus: true } : {}),
    queryFn: async () => {
      try {
        return await load();
      } catch (error) {
        // Once per failed read, whatever has left the page by the time it ends.
        refusal(error, page);
        throw error;
      }
    },
  });
  // A read that failed after one that held data keeps that data: only a refusal, or no data, fails.
  const held = query.data !== undefined;
  const status = held && !isRefused(query.error) ? 'ready' : query.isError ? 'failed' : 'loading';
  return {
    status,
    data: status === 'ready' ? (query.data as T) : null,
    checkFailed: query.isError && status === 'ready',
    // A read already on its way would overwrite the record, so it is cancelled first.
    put: (doc: T) => {
      void client.cancelQueries({ queryKey: key, exact: true }).then(() => {
        client.setQueryData(key, doc);
      });
    },
    reload: () => void client.resetQueries({ queryKey: key, exact: true }),
    check: async () => {
      await client.refetchQueries({ queryKey: key, exact: true });
      const state = client.getQueryState<T>(key);
      return state?.status === 'error' ? null : { data: state?.data as T };
    },
  };
}

/** Several reads of one kind as one state, `useLoad`'s second form for a list read a part at a time (the orders' weeks): `keys` name the reads, `load(index)` reads the one at that index, and the status is `useLoad`'s rule over them all: `data` is `null` until the first is held and holds each read held after it, a read that failed with data held leaves `checkFailed`, and one that failed with none, or was refused, fails the whole. `settled` says no read is still pending; `reload` empties every read and runs them again. */
export function useLoads<T>(
  keys: readonly QueryKey[],
  load: (index: number) => Promise<T>,
  page: Refusal,
): {
  status: 'loading' | 'failed' | 'ready';
  data: T[] | null;
  checkFailed: boolean;
  settled: boolean;
  reload: () => void;
} {
  const client = useQueryClient();
  const reads = useQueries({
    queries: keys.map((queryKey, index) => ({
      queryKey,
      queryFn: async () => {
        try {
          return await load(index);
        } catch (error) {
          // Once per failed read, whatever has left the page by the time it ends.
          refusal(error, page);
          throw error;
        }
      },
    })),
  });
  const failed = reads.some(
    (read) => read.isError && (read.data === undefined || isRefused(read.error)),
  );
  const first = reads[0]?.data;
  return {
    status: failed ? 'failed' : first === undefined ? 'loading' : 'ready',
    data:
      first === undefined
        ? null
        : reads.flatMap((read) => (read.data === undefined ? [] : [read.data])),
    checkFailed: !failed && reads.some((read) => read.isError),
    settled: reads.every((read) => !read.isPending),
    reload: () => keys.forEach((key) => void client.resetQueries({ queryKey: key, exact: true })),
  };
}
