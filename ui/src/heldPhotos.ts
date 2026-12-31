import { type PhotoSource, photoSourceSchema } from '@credo/shared';
import type { KeyValue } from './copies';
import type { PlaceReading } from './photoTypes';

/** A photo the driver holds until it is sent: made small, with the phone's clock when it reached the page, how it was made and the place read for it where it was the camera's. */
export type Held = {
  id: string;
  picture: string;
  takenAt: number;
  source: PhotoSource;
  place: PlaceReading | null;
  /** The place in words, where a lookup of the fix gave them in time. */
  placeWords: string | null;
};

/** How long a photo never sent stays on the device. */
export const HELD_MS = 7 * 24 * 60 * 60 * 1000;

/** A store that lasts as long as the page, for where the device keeps none. */
export function memoryKeyValue(): KeyValue {
  const kept = new Map<string, string>();
  return {
    get: (key) => Promise.resolve(kept.get(key)),
    set: (key, value) => Promise.resolve(void kept.set(key, value)),
    del: (key) => Promise.resolve(void kept.delete(key)),
    keys: () => Promise.resolve([...kept.keys()]),
  };
}

/** What every key of a held photo begins with. */
const PREFIX = 'held';

/** Whose photos: the company's code and the person. Another of either on the same phone reads none of them. */
export type HeldScope = { company: string; person: string };

/** What a person's keys begin with under `prefix`: the company and the person, so that no other of either reads one. */
export const scopeKey = (prefix: string, { company, person }: HeldScope) =>
  `${prefix}|${encodeURIComponent(company)}|${encodeURIComponent(person)}|`;

/** How often each person has signed out of a store, by the prefix of their keys. */
const signOuts = new WeakMap<KeyValue, Map<string, number>>();

/** One person's visit to a store: `open` until they sign out, so that what is under way at a sign-out writes nothing
 * after it; `leave` is the sign-out. */
export function visitOf(kv: KeyValue, prefix: string) {
  const counts = signOuts.get(kv) ?? new Map<string, number>();
  signOuts.set(kv, counts);
  const out = () => counts.get(prefix) ?? 0;
  const born = out();
  return { open: () => out() === born, leave: () => void counts.set(prefix, out() + 1) };
}

/** The writes of one store, one after another: each reads what the one before wrote. */
const queues = new WeakMap<KeyValue, Promise<unknown>>();

/** Runs after the writes before it, whoever's on the same store. A device that refuses the storage is not an
 * error: what was to be kept goes on as it would without it, and this answers `without`. */
export function queued<T>(kv: KeyValue, work: () => Promise<T>, without: T): Promise<T> {
  const next = (queues.get(kv) ?? Promise.resolve()).then(work).catch(() => without);
  queues.set(kv, next);
  return next;
}

/** What a store refused to write, by key, held as long as the app runs; and when each photo's days were last started. */
type Aside = { unkept: Map<string, string>; renewed: Map<string, number> };
const asides = new WeakMap<KeyValue, Aside>();
function asideOf(kv: KeyValue) {
  const aside: Aside = asides.get(kv) ?? {
    unkept: new Map<string, string>(),
    renewed: new Map<string, number>(),
  };
  asides.set(kv, aside);
  return aside;
}

/** A key's text: the one held for the page where the device refused it, else the device's. */
const textAt = async (kv: KeyValue, key: string) =>
  asideOf(kv).unkept.get(key) ?? (await kv.get(key).catch(() => undefined));

/** Writes a key's text, or holds it for the page where the device refuses; true where the device kept it. */
async function keptOrHeld(kv: KeyValue, key: string, text: string) {
  const { unkept } = asideOf(kv);
  try {
    await kv.set(key, text);
    unkept.delete(key);
    return true;
  } catch {
    unkept.set(key, text);
    return false;
  }
}

/** Whether a value read back is a photo still to be sent, not older than `HELD_MS`. */
const isHeld = (one: unknown, now: number): one is Held => {
  if (typeof one !== 'object' || one === null) return false;
  const { id, picture, takenAt, source } = one as Partial<Held>;
  return (
    typeof id === 'string' &&
    typeof picture === 'string' &&
    typeof takenAt === 'number' &&
    takenAt > now - HELD_MS &&
    photoSourceSchema.safeParse(source).success
  );
};

/** The photos a key holds that are still good; what does not read is none. */
async function heldAt(kv: KeyValue, key: string, now: number): Promise<Held[]> {
  const text = await textAt(kv, key);
  if (text === undefined) return [];
  let found: unknown;
  try {
    found = JSON.parse(text);
  } catch {
    return [];
  }
  return Array.isArray(found) ? found.filter((one) => isHeld(one, now)) : [];
}

/** Writes a key's photos; with none left the key goes. */
async function keep(kv: KeyValue, key: string, photos: readonly Held[]) {
  if (photos.length === 0) {
    asideOf(kv).unkept.delete(key);
    await kv.del(key);
  } else await keptOrHeld(kv, key, JSON.stringify(photos));
}

/** One person's photos not sent yet, kept on the device by the delivery's id. Those the device refuses to write are
 * held for the page. None is added once the person has signed out, or once `alive` says the session held is another
 * than the one the store was made for. */
export function heldPhotos(
  kv: KeyValue,
  scope: HeldScope,
  now: () => number = Date.now,
  alive: () => boolean = () => true,
) {
  const prefix = scopeKey(PREFIX, scope);
  const visit = visitOf(kv, prefix);
  const { unkept } = asideOf(kv);
  const change = (delivery: string, next: (held: Held[]) => Held[]) =>
    queued(
      kv,
      async () => {
        const key = prefix + delivery;
        await keep(kv, key, next(await heldAt(kv, key, now())));
      },
      undefined,
    );
  return {
    read: (delivery: string) => queued(kv, () => heldAt(kv, prefix + delivery, now()), []),
    add: (delivery: string, photo: Held) =>
      change(delivery, (held) =>
        // asked as the write runs: a sign-out may have come while it waited
        visit.open() && alive() ? [...held.filter(({ id }) => id !== photo.id), photo] : held,
      ),
    remove: (delivery: string, ids: readonly string[]) =>
      change(delivery, (held) => held.filter(({ id }) => !ids.includes(id))),
    /** The deliveries that have a photo not sent. */
    deliveries: () =>
      queued(kv, async () => {
        const found: string[] = [];
        const written = await kv.keys().catch(() => []);
        for (const key of new Set([...written, ...unkept.keys()])) {
          if (!key.startsWith(prefix)) continue;
          if ((await heldAt(kv, key, now())).length > 0) found.push(key.slice(prefix.length));
        }
        return found;
      }, []),
    /** A sign-out: this person's photos leave the device. */
    forget: () => {
      visit.leave();
      return queued(
        kv,
        async () => {
          for (const key of [...unkept.keys()]) if (key.startsWith(prefix)) unkept.delete(key);
          for (const key of await kv.keys()) if (key.startsWith(prefix)) await kv.del(key);
        },
        undefined,
      );
    },
  };
}
export type HeldPhotoStore = ReturnType<typeof heldPhotos>;

/** How long a photo of what a customer sent stays on the device: as long as the order typed with it. */
export const ORDER_HELD_MS = 3 * 24 * 60 * 60 * 1000;

/** What every key of such a photo begins with: one key a photo, by the id its order names. */
const ORDER_PREFIX = 'held-order';

/** The picture a key's text holds, while it is not too old; what does not read is none. */
function pictureIn(text: string | undefined, now: number) {
  if (text === undefined) return undefined;
  try {
    const { picture, at } = JSON.parse(text) as { picture?: unknown; at?: unknown };
    return typeof picture === 'string' && typeof at === 'number' && at > now - ORDER_HELD_MS
      ? picture
      : undefined;
  } catch {
    return undefined;
  }
}

/** How often at most a kept form starts its photos' days anew: a form is kept at every key press. */
const RENEW_MS = 60 * 1000;

/** One person's photos of what customers sent, not yet sent with their order, kept on the device by the photo's id.
 * One the device refuses to write is held for the page. Nothing is written once the person has signed out, or once
 * `alive` says the session held is another than the one the store was made for. */
export function orderPhotos(
  kv: KeyValue,
  scope: HeldScope,
  now: () => number = Date.now,
  alive: () => boolean = () => true,
) {
  const prefix = scopeKey(ORDER_PREFIX, scope);
  const visit = visitOf(kv, prefix);
  const open = () => visit.open() && alive();
  const { unkept, renewed } = asideOf(kv);
  const write = async (key: string, picture: string) => {
    const at = now();
    renewed.set(key, at);
    return keptOrHeld(kv, key, JSON.stringify({ picture, at }));
  };
  return {
    /** Whether the device kept it. */
    put: (id: string, picture: string) =>
      queued(kv, async () => open() && (await write(prefix + id, picture)), false),
    /** The form that names these photos is kept: their days start again. */
    renew: (ids: readonly string[]) =>
      queued(
        kv,
        async () => {
          for (const id of ids) {
            const key = prefix + id;
            if (!open() || now() - (renewed.get(key) ?? -Infinity) < RENEW_MS) continue;
            const picture = pictureIn(await textAt(kv, key), now());
            if (picture !== undefined) await write(key, picture);
          }
        },
        undefined,
      ),
    /** The pictures the device holds of these ids, by id. */
    read: (ids: readonly string[]) =>
      queued<Record<string, string>>(
        kv,
        async () => {
          const found: Record<string, string> = {};
          for (const id of ids) {
            const picture = pictureIn(await textAt(kv, prefix + id), now());
            if (picture !== undefined) found[id] = picture;
          }
          return found;
        },
        {},
      ),
    remove: (id: string) =>
      queued(
        kv,
        async () => {
          unkept.delete(prefix + id);
          await kv.del(prefix + id);
        },
        undefined,
      ),
    /** A sign-out: this person's pictures leave the device. */
    forget: () => {
      visit.leave();
      return queued(
        kv,
        async () => {
          for (const map of [unkept, renewed]) {
            for (const key of [...map.keys()]) if (key.startsWith(prefix)) map.delete(key);
          }
          for (const key of await kv.keys()) if (key.startsWith(prefix)) await kv.del(key);
        },
        undefined,
      );
    },
  };
}
export type OrderPhotoStore = ReturnType<typeof orderPhotos>;

/** At boot: the photos older than `HELD_MS`, and the orders' older than `ORDER_HELD_MS`, leave the device, whoever's
 * they are. */
export function sweepHeld(kv: KeyValue, now: number) {
  return queued(
    kv,
    async () => {
      for (const key of await kv.keys()) {
        if (key.startsWith(`${PREFIX}|`)) await keep(kv, key, await heldAt(kv, key, now));
        if (key.startsWith(`${ORDER_PREFIX}|`) && pictureIn(await kv.get(key), now) === undefined)
          await kv.del(key);
      }
    },
    undefined,
  );
}
