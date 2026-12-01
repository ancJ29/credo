import {
  ATTEMPTS,
  CStorageError,
  recordKeys,
  type StoredOwnPasskey,
  type StoredOwnPasskeys,
  type StoredPasskey,
  storedOwnPasskeysSchema,
} from '@credo/shared';
import { CHALLENGE_MS } from '../calling/challenge';
import type { RecordStore } from './records';

/** A company person's passkeys, one record an owner under the tenant: read with its tag, written
 * over that tag. A record that does not parse is a fault, a 500 that names its kind and never its
 * key, and is never written over. */

export type ReadOwnPasskeys = { record: StoredOwnPasskeys; tag: string };

export async function readOwnPasskeys(
  storage: RecordStore,
  tenantId: string,
  handle: string,
): Promise<ReadOwnPasskeys | null> {
  const found = await storage.getRecord(recordKeys.tenant(tenantId).passkeys(handle));
  if (!found) return null;
  const parsed = storedOwnPasskeysSchema.safeParse(found.data);
  if (!parsed.success) throw new Error('a passkey record does not parse');
  return { record: parsed.data, tag: found.tag };
}

/** Adds `passkey` beside the ones held, over the tag read; a moved tag reads again, {@link ATTEMPTS}
 * times at most, and a passkey found held then is `duplicate`. The first add makes the record. */
export async function addOwnPasskey(
  storage: RecordStore,
  tenantId: string,
  handle: string,
  passkey: StoredOwnPasskey,
): Promise<'added' | 'duplicate'> {
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const held = await readOwnPasskeys(storage, tenantId, handle);
    if (held?.record.passkeys.some((kept) => kept.id === passkey.id)) return 'duplicate';
    const next: StoredOwnPasskeys = {
      passkeys: [...(held?.record.passkeys ?? []), passkey],
      spent: held?.record.spent ?? [],
    };
    const key = recordKeys.tenant(tenantId).passkeys(handle);
    if ((await storage.putRecord(key, next, held?.tag ?? null)) === 'saved') return 'added';
  }
  throw new CStorageError(412, 'a person’s passkeys moved on every attempt to add one');
}

/** Removes the passkey `passkeyId` from the ones held, over the tag read; a moved tag reads again,
 * {@link ATTEMPTS} times at most. Returns the passkeys left (the record stays, empty, when the last
 * goes), or null where the person holds no such passkey. Nothing else of the record moves. */
export async function removeOwnPasskey(
  storage: RecordStore,
  tenantId: string,
  handle: string,
  passkeyId: string,
): Promise<StoredOwnPasskey[] | null> {
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const held = await readOwnPasskeys(storage, tenantId, handle);
    if (!held?.record.passkeys.some((kept) => kept.id === passkeyId)) return null;
    const next: StoredOwnPasskeys = {
      ...held.record,
      passkeys: held.record.passkeys.filter((kept) => kept.id !== passkeyId),
    };
    const key = recordKeys.tenant(tenantId).passkeys(handle);
    if ((await storage.putRecord(key, next, held.tag)) === 'saved') return next.passkeys;
  }
  throw new CStorageError(412, 'a person’s passkeys moved on every attempt to remove one');
}

/** Gives the passkey `passkeyId` the name `name`, over the tag read; a moved tag reads again,
 * {@link ATTEMPTS} times at most. Returns the passkeys held, or null where the person holds no such
 * passkey. Nothing else of the record moves. */
export async function renameOwnPasskey(
  storage: RecordStore,
  tenantId: string,
  handle: string,
  passkeyId: string,
  name: string,
): Promise<StoredOwnPasskey[] | null> {
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const held = await readOwnPasskeys(storage, tenantId, handle);
    if (!held?.record.passkeys.some((kept) => kept.id === passkeyId)) return null;
    const next: StoredOwnPasskeys = {
      ...held.record,
      passkeys: held.record.passkeys.map((kept) =>
        kept.id === passkeyId ? { ...kept, name } : kept,
      ),
    };
    const key = recordKeys.tenant(tenantId).passkeys(handle);
    if ((await storage.putRecord(key, next, held.tag)) === 'saved') return next.passkeys;
  }
  throw new CStorageError(412, 'a person’s passkeys moved on every attempt to rename one');
}

/** Removes every passkey a person holds, over the tag read; a moved tag reads again, {@link ATTEMPTS}
 * times at most. Returns how many were removed (none where there is no record, which is not made). */
export async function removeAllOwnPasskeys(
  storage: RecordStore,
  tenantId: string,
  handle: string,
): Promise<number> {
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const held = await readOwnPasskeys(storage, tenantId, handle);
    if (!held || held.record.passkeys.length === 0) return 0;
    const key = recordKeys.tenant(tenantId).passkeys(handle);
    if ((await storage.putRecord(key, { ...held.record, passkeys: [] }, held.tag)) === 'saved') {
      return held.record.passkeys.length;
    }
  }
  throw new CStorageError(412, 'a person’s passkeys moved on every attempt to remove them all');
}

/** The library's verdict on an answer for one passkey: the counter it moves on to, or null where it
 * refuses. */
export type SpendCheck = (passkey: StoredPasskey) => Promise<number | null>;

/** A passkey's answer to a challenge, taken once: the passkey the answer names is found, `check`
 * (the library's verdict, the counter it moves on to) is asked, and the counter, the last use and
 * the challenge's spend are written in one write over the tag read. A moved tag reads again, so a
 * replay that lost the race finds its challenge spent; {@link ATTEMPTS} times at most. Returns
 * `refused` for no record, no such passkey, a challenge already spent or an answer the library
 * refuses, and says no more. */
export async function spendOwnPasskey(
  storage: RecordStore,
  tenantId: string,
  handle: string,
  passkeyId: string,
  spentHash: string,
  now: () => number,
  check: SpendCheck,
): Promise<'spent' | 'refused'> {
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const held = await readOwnPasskeys(storage, tenantId, handle);
    const passkey = held?.record.passkeys.find((candidate) => candidate.id === passkeyId);
    if (!held || !passkey) return 'refused';
    if (held.record.spent.some((spent) => spent.hash === spentHash)) return 'refused';
    const counter = await check(passkey);
    if (counter === null) return 'refused';
    const next: StoredOwnPasskeys = {
      passkeys: held.record.passkeys.map((candidate) =>
        candidate === passkey ? { ...candidate, counter, lastUsedAt: now() } : candidate,
      ),
      spent: [
        ...held.record.spent.filter((spent) => spent.at > now() - CHALLENGE_MS),
        { hash: spentHash, at: now() },
      ],
    };
    const key = recordKeys.tenant(tenantId).passkeys(handle);
    if ((await storage.putRecord(key, next, held.tag)) === 'saved') return 'spent';
  }
  throw new CStorageError(412, 'a person’s passkeys moved on every attempt to sign in');
}
