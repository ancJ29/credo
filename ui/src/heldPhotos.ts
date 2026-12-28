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

/** What every key of a held photo begins with. */
const PREFIX = 'held';

/** Whose photos: the company's code and the person. Another of either on the same phone reads none of them. */
export type HeldScope = { company: string; person: string };

/** What a person's keys begin with under `prefix`: the company and the person, so that no other of either reads one. */
export const scopeKey = (prefix: string, { company, person }: HeldScope) =>
  `${prefix}|${encodeURIComponent(company)}|${encodeURIComponent(person)}|`;

/** The writes of one store, one after another: each reads what the one before wrote. */
const queues = new WeakMap<KeyValue, Promise<unknown>>();

/** Runs after the writes before it, whoever's on the same store. A device that refuses the storage is not an
 * error: what was to be kept goes on as it would without it, and this answers `without`. */
export function queued<T>(kv: KeyValue, work: () => Promise<T>, without: T): Promise<T> {
  const next = (queues.get(kv) ?? Promise.resolve()).then(work).catch(() => without);
  queues.set(kv, next);
  return next;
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
  const text = await kv.get(key);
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
  if (photos.length === 0) await kv.del(key);
  else await kv.set(key, JSON.stringify(photos));
}

/** One person's photos not sent yet, kept on the device by the delivery's id. */
export function heldPhotos(kv: KeyValue, scope: HeldScope, now: () => number = Date.now) {
  const prefix = scopeKey(PREFIX, scope);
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
      change(delivery, (held) => [...held.filter(({ id }) => id !== photo.id), photo]),
    remove: (delivery: string, ids: readonly string[]) =>
      change(delivery, (held) => held.filter(({ id }) => !ids.includes(id))),
    /** The deliveries that have a photo not sent. */
    deliveries: () =>
      queued(kv, async () => {
        const found: string[] = [];
        for (const key of await kv.keys()) {
          if (!key.startsWith(prefix)) continue;
          if ((await heldAt(kv, key, now())).length > 0) found.push(key.slice(prefix.length));
        }
        return found;
      }, []),
    /** A sign-out: this person's photos leave the device. */
    forget: () =>
      queued(
        kv,
        async () => {
          for (const key of await kv.keys()) if (key.startsWith(prefix)) await kv.del(key);
        },
        undefined,
      ),
  };
}
export type HeldPhotoStore = ReturnType<typeof heldPhotos>;

/** At boot: the photos older than `HELD_MS` leave the device, whoever's they are. */
export function sweepHeld(kv: KeyValue, now: number) {
  return queued(
    kv,
    async () => {
      for (const key of await kv.keys()) {
        if (key.startsWith(`${PREFIX}|`)) await keep(kv, key, await heldAt(kv, key, now));
      }
    },
    undefined,
  );
}
