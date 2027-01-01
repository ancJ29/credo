import type { KeyValue } from './copies';
import { type HeldScope, queued, scopeKey } from './heldPhotos';

/** How long after a driver last opened a changed note the device remembers it. */
export const SEEN_MS = 7 * 24 * 60 * 60 * 1000;

/** What every key of a seen change begins with: one key a note. */
const PREFIX = 'seen';
/** And of a cancelled note its driver has opened, one key a note. */
const GONE = 'gone';
const DAY_MS = 24 * 60 * 60 * 1000;

/** Whether what was kept of a cancelled note still reads and its day, in Vietnam, is no older than seven days. */
async function goneHeld(kv: KeyValue, key: string, now: number) {
  const text = await kv.get(key);
  try {
    const { day } = JSON.parse(text!) as { day?: unknown };
    // the day itself and the seven after it
    return typeof day === 'string' && Date.parse(`${day}T00:00:00+07:00`) + 8 * DAY_MS > now;
  } catch {
    return false;
  }
}

/** What a key holds, where it still reads and is not older than `SEEN_MS`: the time of the change last opened. */
async function seenAt(kv: KeyValue, key: string, now: number) {
  const text = await kv.get(key);
  if (text === undefined) return undefined;
  try {
    const { change, at } = JSON.parse(text) as { change?: unknown; at?: unknown };
    return typeof change === 'number' && typeof at === 'number' && at > now - SEEN_MS
      ? change
      : undefined;
  } catch {
    return undefined;
  }
}

/** Which changes of their notes one person has opened, kept on the device by the note's id; nothing is sent, and
 * nothing is written once `alive` says the session held is another than the one the store was made for. */
export function seenChanges(
  kv: KeyValue,
  scope: HeldScope,
  now: () => number = Date.now,
  alive: () => boolean = () => true,
) {
  const prefix = scopeKey(PREFIX, scope);
  const gonePrefix = scopeKey(GONE, scope);
  return {
    /** The cancelled notes this person has opened, by id. */
    gone: () =>
      queued<readonly string[]>(kv, async () => {
        const found: string[] = [];
        for (const key of await kv.keys()) {
          if (key.startsWith(gonePrefix) && (await goneHeld(kv, key, now()))) {
            found.push(key.slice(gonePrefix.length));
          }
        }
        return found;
      }, []),
    /** A cancelled note of the day `day` opened. */
    openGone: (id: string, day: string) =>
      queued(
        kv,
        async () => {
          if (alive()) await kv.set(gonePrefix + id, JSON.stringify({ day }));
        },
        undefined,
      ),
    /** The time of the change last opened of each note, by id. */
    read: () =>
      queued<Record<string, number>>(
        kv,
        async () => {
          const found: Record<string, number> = {};
          for (const key of await kv.keys()) {
            if (!key.startsWith(prefix)) continue;
            const change = await seenAt(kv, key, now());
            if (change !== undefined) found[key.slice(prefix.length)] = change;
          }
          return found;
        },
        {},
      ),
    /** A note opened with its change of `change` (none for a note never changed): kept, and answered with the change
     * opened before, 0 for none. */
    open: (id: string, change: number | undefined) =>
      queued(
        kv,
        async () => {
          const before = await seenAt(kv, prefix + id, now());
          if (change !== undefined && alive()) {
            await kv.set(prefix + id, JSON.stringify({ change, at: now() }));
          }
          return before ?? 0;
        },
        0,
      ),
    /** A sign-out: what this person opened leaves the device. */
    forget: () =>
      queued(
        kv,
        async () => {
          for (const key of await kv.keys()) {
            if (key.startsWith(prefix) || key.startsWith(gonePrefix)) await kv.del(key);
          }
        },
        undefined,
      ),
  };
}
export type SeenChangeStore = ReturnType<typeof seenChanges>;

/** Whether a key of either kind was opened too long ago, or no longer reads. */
async function stale(kv: KeyValue, key: string, now: number) {
  return (
    (key.startsWith(`${PREFIX}|`) && (await seenAt(kv, key, now)) === undefined) ||
    (key.startsWith(`${GONE}|`) && !(await goneHeld(kv, key, now)))
  );
}

/** Lets go of `key` where it is `old`. Apart from the reads and not `async`: V8 miscounts a branch that follows an
 * `await`, and the package's coverage then reads one side as never run. */
const dropOld = (kv: KeyValue, key: string, old: boolean) => (old ? kv.del(key) : undefined);

/** At boot: what was opened longer than `SEEN_MS` ago, and what no longer reads, leaves the device, whoever's. */
export function sweepSeen(kv: KeyValue, now: number) {
  return queued(
    kv,
    async () => {
      for (const key of await kv.keys()) await dropOld(kv, key, await stale(kv, key, now));
    },
    undefined,
  );
}
