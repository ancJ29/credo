import { recordKeys } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import type { RecordStore } from '../records/records';
import { storedPasskey } from './passkeys';
import { createSessions } from './sessions';

/**
 * A store of records in memory, each under a tag that changes at every write. A scripted `moved` also gives the record
 * a new tag, as if its own device renewed it at that moment; a removal naming any tag but the current one answers
 * `moved` and removes nothing, as c-storage does.
 */
function memory(removals: ('moved' | 'removed')[] = []) {
  const held = new Map<string, { data: unknown; tag: string }>();
  let writes = 0;
  const store = {
    getRecord: (key: string) => Promise.resolve(held.get(key) ?? null),
    putRecord: (key: string, data: unknown) => {
      const tag = `t${++writes}`;
      held.set(key, { data, tag });
      return Promise.resolve({ tag });
    },
    removeRecord: (key: string, ifTag: string) => {
      const record = held.get(key);
      if (removals.shift() === 'moved') {
        if (record) held.set(key, { ...record, tag: `t${++writes}` });
        return Promise.resolve('moved' as const);
      }
      if (record && record.tag !== ifTag) return Promise.resolve('moved' as const);
      held.delete(key);
      return Promise.resolve('removed' as const);
    },
  } as unknown as RecordStore;
  return { held, store };
}

describe('A session and a passkey as they are stored', () => {
  it('writes no `passkey` on a session a password made, and the key on one a passkey made', async () => {
    const { held, store } = memory();
    const sessions = createSessions({
      storage: store,
      now: () => 1_000,
      keyOf: recordKeys.operatorSession,
    });

    const { authId } = await sessions.issue('device', 'user', '0');
    const named = await sessions.issue('device', 'user', '0', 'key-1');

    const stored = held.get(recordKeys.operatorSession(authId.split('.')[0]));
    expect('passkey' in (stored!.data as object)).toBe(false);
    const kept = held.get(recordKeys.operatorSession(named.authId.split('.')[0]));
    expect((kept!.data as { passkey: string }).passkey).toBe('key-1');
  });

  it('writes no `name` on an unnamed key, and the name on a named one', () => {
    const credential = { id: 'k', publicKey: new Uint8Array([1]), counter: 0 };

    expect('name' in storedPasskey(credential, 1, null)).toBe(false);
    expect(storedPasskey(credential, 1, 'Mine').name).toBe('Mine');
  });
});

describe('A handle used from another device', () => {
  const keyOf = recordKeys.operatorSession;
  const sessionsOn = (store: RecordStore) =>
    createSessions({ storage: store, now: () => 1_000, keyOf });

  it('is refused and its session is gone, even where the first removal finds the session moved', async () => {
    const { held, store } = memory(['moved']);
    const sessions = sessionsOn(store);
    const { authId } = await sessions.issue('phone', 'user', '0');

    expect(await sessions.resolve(authId, 'other')).toBeNull();
    expect(held.has(keyOf(authId.split('.')[0]))).toBe(false);
  });

  it('is still refused where every removal finds the session moved', async () => {
    const { held, store } = memory(Array<'moved'>(50).fill('moved'));
    const sessions = sessionsOn(store);
    const { authId } = await sessions.issue('phone', 'user', '0');

    expect(await sessions.resolve(authId, 'other')).toBeNull();
    expect(held.has(keyOf(authId.split('.')[0]))).toBe(true);
  });
});
