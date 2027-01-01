/** How long a list's narrowing is kept after the list was last used: 4 hours, so a person who goes home and opens it again next day finds it clean. */
export const KEEP_MS = 4 * 60 * 60 * 1000;

/** The lists that keep their narrowing (`deliveries`: the delivery notes' narrowing, the days not in it; `orderWeeks`: how many weeks of orders the list has read, a thing of the orders' own, not of the address; `deliveryDays`: the range of days the delivery requests' list was last drawn for, so a request opened from it goes back to it; `myDeliveries`: the driver's own list, its tab and its narrowing, so a delivery opened from it goes back to the list as it was left; `roundDrafts`: the orders changed on the sort page and not saved, by driver and day; `driverTicks`: the notes a driver ticked to take together, and those they unticked); a sign-out forgets each. */
const KEPT_LISTS = [
  'staff',
  'customers',
  'products',
  'orders',
  'deliveries',
  'orderWeeks',
  'deliveryDays',
  'myDeliveries',
  'roundDrafts',
  'driverTicks',
] as const;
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

/** What every kept list's key starts with. */
const KEEP_PREFIX = 'credo.list.';

const keyOf = ({ client, person }: Scope, list: KeptList) =>
  `${KEEP_PREFIX}${encodeURIComponent(client ?? '')}.${encodeURIComponent(String(person))}.${list}`;

/** The state a kept value holds, or `null` where it is unreadable or was not used for `KEEP_MS`. */
function stateOf(kept: string, now: number): Record<string, unknown> | null {
  try {
    const { at, state } = JSON.parse(kept) as { at: unknown; state: unknown };
    if (
      typeof at === 'number' &&
      now - at <= KEEP_MS &&
      typeof state === 'object' &&
      state !== null &&
      !Array.isArray(state)
    ) {
      return state as Record<string, unknown>;
    }
  } catch {
    // Unreadable: none.
  }
  return null;
}

/** A list's keeps in `store` for one person of one company; `now` is the clock, in milliseconds. */
export function createListKeep(store: Store, now: () => number, scope: Scope): ListKeep {
  return {
    read(list) {
      const key = keyOf(scope, list);
      const kept = store.getItem(key);
      if (kept === null) return null;
      const state = stateOf(kept, now());
      if (state === null) store.removeItem(key);
      return state;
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

/** Removes the keeps nobody read again: every `credo.list.*` key of `store` that is unreadable or was
 * not used for `KEEP_MS`, whoever's it is. Run once at boot; a store that cannot be listed is left. */
export function sweepLists(
  store: Store & Partial<Pick<Storage, 'length' | 'key'>>,
  now: () => number,
) {
  if (store.length === undefined || store.key === undefined) return;
  const keys: string[] = [];
  for (let at = 0; at < store.length; at += 1) {
    const key = store.key(at);
    if (key?.startsWith(KEEP_PREFIX)) keys.push(key);
  }
  for (const key of keys) {
    if (stateOf(String(store.getItem(key)), now()) === null) store.removeItem(key);
  }
}
