/** How long a list's narrowing is kept after the list was last used: 4 hours, so a person who goes home and opens it again next day finds it clean. */
export const KEEP_MS = 4 * 60 * 60 * 1000;

/** The lists that keep their narrowing; a sign-out forgets each. */
const KEPT_LISTS = ['staff'] as const;
export type KeptList = (typeof KEPT_LISTS)[number];

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** Whose keeps these are: the company (its code) and the signed-in person. */
type Scope = { client: string | null; person: string | undefined };

/** What a list reads and writes of its kept narrowing. */
export type ListKeep = {
  /** The state kept for the list, or `null` where none is kept, it was not used for `KEEP_MS` (it is removed) or what was kept is unreadable (removed too). */
  read: (list: KeptList) => Record<string, unknown> | null;
  /** Keeps the state with the time now; a state with nothing set removes the keep. */
  write: (list: KeptList, state: Record<string, unknown>) => void;
};

const keyOf = ({ client, person }: Scope, list: KeptList) =>
  `credo.list.${encodeURIComponent(client ?? '')}.${encodeURIComponent(String(person))}.${list}`;

/** A list's keeps in `store` for one person of one company; `now` is the clock, in milliseconds. */
export function createListKeep(store: Store, now: () => number, scope: Scope): ListKeep {
  return {
    read(list) {
      const key = keyOf(scope, list);
      const kept = store.getItem(key);
      if (kept === null) return null;
      try {
        const { at, state } = JSON.parse(kept) as { at: unknown; state: unknown };
        if (
          typeof at === 'number' &&
          now() - at <= KEEP_MS &&
          typeof state === 'object' &&
          state !== null &&
          !Array.isArray(state)
        ) {
          return state as Record<string, unknown>;
        }
      } catch {
        // Unreadable: dropped below, as none.
      }
      store.removeItem(key);
      return null;
    },
    write(list, state) {
      const key = keyOf(scope, list);
      if (Object.keys(state).length === 0) store.removeItem(key);
      else store.setItem(key, JSON.stringify({ at: now(), state }));
    },
  };
}

/** Removes every list's keep of one person of one company from `store`. */
export function forgetLists(store: Store, scope: Scope) {
  for (const list of KEPT_LISTS) store.removeItem(keyOf(scope, list));
}
