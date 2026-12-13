import {
  recordKeys,
  type StoredOwnPasskey,
  type StoredOwnPasskeys,
  type StoredPasskey,
  storedOwnPasskeysSchema,
} from '@credo/shared';
import { spendChallenge } from '../calling/challenge';
import { type Change, rewrite, type TenantStorage } from './records';

/** A company person's passkeys, one record an owner under the tenant: read with its tag, written
 * over that tag. A record that does not parse is a fault, a 500 that names its kind and never its
 * key, and is never written over. */

export type ReadOwnPasskeys = { record: StoredOwnPasskeys; tag: string };

export async function readOwnPasskeys(
  storage: TenantStorage,
  handle: string,
): Promise<ReadOwnPasskeys | null> {
  const found = await storage.getRecord(recordKeys.tenant(storage.tenantId).passkeys(handle));
  if (!found) return null;
  const parsed = storedOwnPasskeysSchema.safeParse(found.data);
  if (!parsed.success) throw new Error('a passkey record does not parse');
  return { record: parsed.data, tag: found.tag };
}

/** A person's passkeys changed in place, by {@link rewrite}: `change` gives the next record or
 * stops with an answer. */
const rewriteOwn = <A>(
  storage: TenantStorage,
  handle: string,
  change: (held: ReadOwnPasskeys | null) => Change<A> | Promise<Change<A>>,
  failure: string,
) =>
  rewrite(
    storage,
    recordKeys.tenant(storage.tenantId).passkeys(handle),
    () => readOwnPasskeys(storage, handle),
    change,
    failure,
  );

/** Adds `passkey` beside the ones held, over the tag read; a passkey found held is `duplicate`. The
 * first add makes the record. */
export async function addOwnPasskey(
  storage: TenantStorage,
  handle: string,
  passkey: StoredOwnPasskey,
): Promise<'added' | 'duplicate'> {
  return await rewriteOwn<'added' | 'duplicate'>(
    storage,
    handle,
    (held) => {
      if (held?.record.passkeys.some((kept) => kept.id === passkey.id)) {
        return { answer: 'duplicate' };
      }
      const next: StoredOwnPasskeys = {
        passkeys: [...(held?.record.passkeys ?? []), passkey],
        spent: held?.record.spent ?? [],
      };
      return { next, answer: 'added' };
    },
    'a person’s passkeys moved on every attempt to add one',
  );
}

/** Removes the passkey `passkeyId` from the ones held, over the tag read. Returns the passkeys left
 * (the record stays, empty, when the last goes), or null where the person holds no such passkey.
 * Nothing else of the record moves. */
export async function removeOwnPasskey(
  storage: TenantStorage,
  handle: string,
  passkeyId: string,
): Promise<StoredOwnPasskey[] | null> {
  return await rewriteOwn<StoredOwnPasskey[] | null>(
    storage,
    handle,
    (held) => {
      if (!held?.record.passkeys.some((kept) => kept.id === passkeyId)) return { answer: null };
      const next: StoredOwnPasskeys = {
        ...held.record,
        passkeys: held.record.passkeys.filter((kept) => kept.id !== passkeyId),
      };
      return { next, answer: next.passkeys };
    },
    'a person’s passkeys moved on every attempt to remove one',
  );
}

/** Gives the passkey `passkeyId` the name `name`, over the tag read. Returns the passkeys held, or
 * null where the person holds no such passkey. Nothing else of the record moves. */
export async function renameOwnPasskey(
  storage: TenantStorage,
  handle: string,
  passkeyId: string,
  name: string,
): Promise<StoredOwnPasskey[] | null> {
  return await rewriteOwn<StoredOwnPasskey[] | null>(
    storage,
    handle,
    (held) => {
      if (!held?.record.passkeys.some((kept) => kept.id === passkeyId)) return { answer: null };
      const next: StoredOwnPasskeys = {
        ...held.record,
        passkeys: held.record.passkeys.map((kept) =>
          kept.id === passkeyId ? { ...kept, name } : kept,
        ),
      };
      return { next, answer: next.passkeys };
    },
    'a person’s passkeys moved on every attempt to rename one',
  );
}

/** Removes every passkey a person holds, over the tag read. Returns how many were removed (none
 * where there is no record, which is not made). */
export async function removeAllOwnPasskeys(
  storage: TenantStorage,
  handle: string,
): Promise<number> {
  return await rewriteOwn<number>(
    storage,
    handle,
    (held) => {
      if (!held || held.record.passkeys.length === 0) return { answer: 0 };
      return {
        next: { ...held.record, passkeys: [] },
        answer: held.record.passkeys.length,
      };
    },
    'a person’s passkeys moved on every attempt to remove them all',
  );
}

/** The library's verdict on an answer for one passkey: the counter it moves on to, or null where it
 * refuses. */
export type SpendCheck = (passkey: StoredPasskey) => Promise<number | null>;

/** A passkey's answer to a challenge, taken once: the passkey the answer names is found, `check`
 * (the library's verdict, the counter it moves on to) is asked, and the counter, the last use and
 * the challenge's spend are written in one write over the tag read. A moved tag reads again, so a
 * replay that lost the race finds its challenge spent. Returns `refused` for no record, no such
 * passkey, a challenge already spent or an answer the library refuses, and says no more. */
export async function spendOwnPasskey(
  storage: TenantStorage,
  handle: string,
  passkeyId: string,
  spentHash: string,
  now: () => number,
  check: SpendCheck,
): Promise<'spent' | 'refused'> {
  return await rewriteOwn<'spent' | 'refused'>(
    storage,
    handle,
    async (held) => {
      const passkey = held?.record.passkeys.find((candidate) => candidate.id === passkeyId);
      if (!held || !passkey) return { answer: 'refused' };
      if (held.record.spent.some((spent) => spent.hash === spentHash)) return { answer: 'refused' };
      const counter = await check(passkey);
      if (counter === null) return { answer: 'refused' };
      const next = spendChallenge(held.record, passkey, counter, spentHash, now());
      return { next, answer: 'spent' };
    },
    'a person’s passkeys moved on every attempt to sign in',
  );
}
