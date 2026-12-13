import type { CStorageClient } from '@credo/shared';
import { newVersion } from '../src/ids';

/** One c-storage service in memory, for a test that starts no server. Its tags are the service's own
 * way: a write gives its record and its list a new one, whatever it writes, and a removal its list;
 * a write or a removal over a tag that moved is refused. A list is never cut in pages. */
export function memoryStorage() {
  const records = new Map<string, unknown>();
  /** A record's tag by its key, a list's by its prefix, which ends with a dot as no key does. */
  const tags = new Map<string, string>();
  const meets = (key: string, ifTag: string | null | undefined) =>
    ifTag === undefined || (tags.get(key) ?? null) === ifTag;
  const renewList = (key: string) => tags.set(key.slice(0, key.lastIndexOf('.') + 1), newVersion());
  const storage: CStorageClient = {
    getRecord: (key) =>
      Promise.resolve(records.has(key) ? { data: records.get(key), tag: tags.get(key)! } : null),
    listRecords: (prefix) =>
      Promise.resolve({
        records: [...records]
          .filter(([key]) => key.startsWith(prefix))
          .sort(([a], [b]) => (a < b ? -1 : 1))
          .map(([key, data]) => ({ key, data, tag: tags.get(key)! })),
        more: false,
      }),
    tags: (names) => Promise.resolve(names.map((name) => tags.get(name) ?? '')),
    putRecord: (key, data, ifTag) => {
      if (!meets(key, ifTag)) return Promise.resolve('moved');
      const tag = newVersion();
      records.set(key, data);
      tags.set(key, tag);
      renewList(key);
      return Promise.resolve({ tag });
    },
    removeRecord: (key, ifTag) => {
      if (!meets(key, ifTag)) return Promise.resolve('moved');
      if (records.delete(key)) {
        tags.delete(key);
        renewList(key);
      }
      return Promise.resolve('removed');
    },
    health: () => Promise.resolve({ buildVersion: 'dev' }),
    status: () => Promise.resolve({ freeBytes: 1, lastWriteAt: null }),
  };
  return { records, storage };
}
