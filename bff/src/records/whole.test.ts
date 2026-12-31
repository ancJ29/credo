import {
  ATTEMPTS,
  CStorageError,
  LIST_FULL,
  RECORD_DELETED,
  type RecordKind,
  schemaVersionSchema,
  storedOf,
  storedRecordOf,
  WRITES_PER_CALL,
} from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { memoryStorage } from '../../tests/memory-storage';
import { replyFor } from '../errors';
import { newId } from '../ids';
import { type RecordStore, tenantStorage } from './records';
import {
  change,
  changeAll,
  HELD_MAX_BYTES,
  LIST_MAX_BYTES,
  mustHold,
  part,
  readWhole,
  saveOver,
  versionOfList,
  type WholeList,
} from './whole';

type Thing = { id: string; text: string; schemaVersion?: string | undefined; later?: string };
const FIRST = '20261201-0900-aaaa';
const SECOND = '20261205-0900-bbbb';
const thingSchema = z.strictObject({
  id: z.string(),
  text: z.string(),
  schemaVersion: schemaVersionSchema.optional(),
  later: z.string().optional(),
});
/** A list of things whose kind has the forms given: the second adds a field, `later`. */
const thingsOf = (kind: RecordKind): WholeList<Thing> => ({
  name: 'things',
  kind,
  key: (tenantId) => `tenant.${tenantId}.things.list`,
  schema: storedOf(
    z.strictObject({
      numbering: z.record(z.string(), z.number()).optional(),
      records: z.array(
        z.strictObject({ v: z.string(), record: storedRecordOf(kind, thingSchema) }),
      ),
    }),
  ),
});
/** A second list, of the same things, under a key of its own. */
const OTHERS: WholeList<Thing> = {
  ...thingsOf({ forms: [{ version: FIRST, migrate: null }] }),
  name: 'others',
  key: (tenantId) => `tenant.${tenantId}.others.list`,
};
const ONE_FORM: RecordKind = { forms: [{ version: FIRST, migrate: null }] };
const TWO_FORMS: RecordKind = {
  forms: [
    { version: FIRST, migrate: null },
    { version: SECOND, migrate: (older) => ({ later: `${String(older.text)}!` }) },
  ],
};
const THINGS = thingsOf(ONE_FORM);
const thing = (id: string, text = id): Thing => ({ id, text });

/** One company's list in memory. `at` is run before each call on the store and may do it in its place;
 * `asked` names the calls in order, and `lines` is what the log was given. */
function company() {
  const { storage: store } = memoryStorage();
  const id = newId();
  const asked: string[] = [];
  const lines: object[] = [];
  const at: {
    put?: (store: RecordStore, ...put: Parameters<RecordStore['putRecord']>) => unknown;
    get?: () => unknown;
    /** Run after a list is read, before it is handed back. */
    after?: () => unknown;
    tags?: () => unknown;
    many?: (store: RecordStore, ...put: Parameters<RecordStore['putRecords']>) => unknown;
  } = {};
  const through: RecordStore = {
    ...store,
    tags: async (names) => {
      asked.push('tags');
      await at.tags?.();
      return await store.tags(names);
    },
    getRecord: async (key) => {
      asked.push('get');
      await at.get?.();
      const got = await store.getRecord(key);
      await at.after?.();
      return got;
    },
    putRecord: async (...put) => {
      asked.push('put');
      const did = await at.put?.(store, ...put);
      return did === undefined
        ? await store.putRecord(...put)
        : (did as Awaited<ReturnType<RecordStore['putRecord']>>);
    },
    putRecords: async (...put) => {
      asked.push('puts');
      const did = await at.many?.(store, ...put);
      return did === undefined
        ? await store.putRecords(...put)
        : (did as Awaited<ReturnType<RecordStore['putRecords']>>);
    },
  };
  const storage = tenantStorage(through, id);
  const log = { info: (fields: object) => void lines.push(fields) };
  const asking = { storage, log };
  /** Another person's save, on the store itself. */
  const theirs = (record: Thing) =>
    change({ storage: tenantStorage(store, id), log }, THINGS, () => ({
      put: [record],
      answer: null,
    }));
  const texts = async () =>
    (await readWhole(tenantStorage(store, id), THINGS)).records.map(({ record }) => record.text);
  return { store, id, storage, asking, asked, at, lines, theirs, texts };
}
const status = async (act: Promise<unknown>) =>
  await act.then(
    () => 200,
    (error: unknown) => replyFor(error).status,
  );
const lost = () => {
  throw new CStorageError(null, 'c-storage did not answer a put');
};

describe('a list changed in place', () => {
  it('puts a record in the place of the one of its id and a new one last, each with a version of its own, and keeps the numbers given', async () => {
    const c = company();
    const first = await change(c.asking, THINGS, () => ({
      put: [thing('b'), thing('a')],
      numbering: { 'T-': 2 },
      answer: 'made',
    }));
    const second = await change(c.asking, THINGS, () => ({
      put: [thing('b', 'changed'), thing('c')],
      answer: 'saved',
    }));

    const list = await readWhole(c.storage, THINGS);
    expect(list.numbering).toEqual({ 'T-': 2 });
    expect(list.records).toEqual([second.put[0], first.put[1], second.put[1]]);
    expect(new Set([...first.put, ...second.put].map(({ v }) => v)).size).toBe(4);
    expect([first.answer, second.answer]).toEqual(['made', 'saved']);
  });

  it('says how the write moved the list: from none or the version read to the one the store then gives', async () => {
    const c = company();
    const first = await change(c.asking, THINGS, () => ({ put: [thing('a')], answer: null }));
    const second = await change(c.asking, THINGS, () => ({ out: 'a', answer: null }));

    expect(first.copy.before).toBe('');
    expect(second.copy).toEqual({
      before: first.copy.after,
      after: await versionOfList(c.storage, THINGS),
    });
    expect(second.copy.after).not.toBe(second.copy.before);
  });

  it('writes nothing where nothing is put and nothing taken out', async () => {
    const c = company();
    const { copy, put } = await change(c.asking, THINGS, () => ({ put: [], answer: null }));

    expect({ copy, put }).toEqual({ copy: { before: '', after: '' }, put: [] });
    expect(c.asked).toEqual(['get']);
  });

  it('lets two people save two records at once: the second’s write is moved once and lands, and one line of the log counts its tries', async () => {
    const c = company();
    await c.theirs(thing('a'));
    const before = await c.theirs(thing('b'));
    let once = true;
    c.at.put = async () => {
      if (once) {
        once = false;
        await c.theirs(thing('b', 'theirs'));
      }
    };

    const { copy } = await change(c.asking, THINGS, (list) => {
      expect(mustHold(list, 'a', list.records[0].v)).toEqual({
        ...thing('a'),
        schemaVersion: FIRST,
      });
      return { put: [thing('a', 'ours')], answer: null };
    });

    expect(await c.texts()).toEqual(['ours', 'theirs']);
    // what the page held before either save is not told it is whole
    expect(copy.before).not.toBe(before.copy.after);
    expect(c.lines).toEqual([
      { list: 'things', records: 2, bytes: expect.any(Number) as number, tries: 2 },
    ]);
  });

  it('gives up after its tries as a 503, with nothing of it written', async () => {
    const c = company();
    c.at.put = () => 'moved';

    expect(
      await status(change(c.asking, THINGS, () => ({ put: [thing('a')], answer: null }))),
    ).toBe(503);
    expect(await c.texts()).toEqual([]);
    expect(c.lines).toEqual([expect.objectContaining({ tries: ATTEMPTS })]);
  });

  it('reads a write whose answer was lost as saved by the version it made, and tells no copy it is whole', async () => {
    const c = company();
    const held = await c.theirs(thing('b'));
    c.at.put = async (store, ...put) => {
      await store.putRecord(...put);
      await c.theirs(thing('b', 'after ours'));
      lost();
    };

    const done = await change(c.asking, THINGS, () => ({ put: [thing('a')], answer: 'kept' }));

    expect(done.answer).toBe('kept');
    expect(await c.texts()).toEqual(['after ours', 'a']);
    expect(done.copy.before).toBe(done.copy.after);
    expect(done.copy.before).not.toBe(held.copy.after);
  });

  it('lets the failure stand when the answer was lost and the record is not there, or cannot be read', async () => {
    const c = company();
    await c.theirs(thing('a', 'before'));
    const save = () => change(c.asking, THINGS, () => ({ put: [thing('a')], answer: null }));
    c.at.put = lost;
    expect(await status(save())).toBe(503);

    c.at.put = async (store, ...put) => {
      await store.putRecord(...put);
      c.at.get = lost;
      lost();
    };
    expect(await status(save())).toBe(503);
  });

  it('reads a removal whose answer was lost as done where the record is gone, and as failed where it is there', async () => {
    const c = company();
    await c.theirs(thing('a'));
    const remove = () => change(c.asking, THINGS, () => ({ out: 'a', answer: null }));
    c.at.put = lost;
    expect(await status(remove())).toBe(503);
    c.at.put = async (store, ...put) => {
      await store.putRecord(...put);
      lost();
    };
    expect(await status(remove())).toBe(200);
    expect(await c.texts()).toEqual([]);
  });

  it('refuses an add to a full list, 413, and still takes a save and a removal in it', async () => {
    const c = company();
    const big = 'x'.repeat(LIST_MAX_BYTES - 200);
    await c.theirs(thing('a', big));
    const add = change(c.asking, THINGS, () => ({ put: [thing('b')], answer: null }));
    const save = change(c.asking, THINGS, () => ({ put: [thing('a', `${big}${big}`)], answer: 0 }));

    await expect(add).rejects.toMatchObject({ status: 413, extra: { details: LIST_FULL } });
    expect(await status(save)).toBe(200);
    expect((await c.texts()).map((text) => text.length)).toEqual([2 * big.length]);
  });

  it('is a fault that names the list and never its key when what is stored does not parse', async () => {
    const c = company();
    await c.store.putRecord(THINGS.key(c.id), { records: 'x' });

    const fault = await readWhole(c.storage, THINGS).catch((error: unknown) => error);

    expect((fault as Error).message).toBe('the things record does not parse');
    expect(replyFor(fault).status).toBe(500);
  });
});

describe('two lists changed together', () => {
  const both = (
    c: ReturnType<typeof company>,
    steps: { things?: () => void; others?: () => void } = {},
  ) =>
    changeAll(c.asking, [
      part(THINGS, () => (steps.things?.(), { put: [thing('a', 'ours')], answer: 'things' })),
      part(OTHERS, () => (steps.others?.(), { put: [thing('z', 'ours')], answer: 'others' })),
    ]);
  const others = async (c: ReturnType<typeof company>) =>
    (await readWhole(tenantStorage(c.store, c.id), OTHERS)).records.map(
      ({ record }) => record.text,
    );

  it('writes both lists in one call, each answered with its own records and the tags it moved to', async () => {
    const c = company();
    const [first, second] = await both(c);

    expect([first.answer, second.answer]).toEqual(['things', 'others']);
    expect(await c.texts()).toEqual(['ours']);
    expect(await others(c)).toEqual(['ours']);
    expect(c.asked.filter((call) => call.startsWith('put'))).toEqual(['puts']);
    expect(first.copy).toEqual({ before: '', after: (await c.store.tags([THINGS.key(c.id)]))[0] });
    expect(second.copy.after).toBe((await c.store.tags([OTHERS.key(c.id)]))[0]);
  });

  it('writes both or neither: a list moved since it was read leaves the other as it was, and both are read again', async () => {
    const c = company();
    await c.theirs(thing('a', 'before'));
    let asked = 0;
    let once = true;
    c.at.many = async () => {
      if (once) {
        once = false;
        await c.theirs(thing('b', 'theirs'));
        expect(await others(c)).toEqual([]);
      }
    };

    await both(c, { things: () => (asked += 1), others: () => (asked += 10) });

    expect(asked).toBe(22);
    expect(await c.texts()).toEqual(['ours', 'theirs']);
    expect(await others(c)).toEqual(['ours']);
    expect(c.lines).toEqual([
      { list: 'things and the others', records: 2, bytes: expect.any(Number) as number, tries: 2 },
    ]);
  });

  it('gives up after its tries as a 503, with nothing of it written in either list', async () => {
    const c = company();
    c.at.many = () => 'moved';

    expect(await status(both(c))).toBe(503);
    expect(await c.texts()).toEqual([]);
    expect(await others(c)).toEqual([]);
    expect(c.lines).toEqual([expect.objectContaining({ tries: ATTEMPTS })]);
  });

  it('reads a call whose answer was lost as saved where both lists hold the versions it made, and tells no copy it is whole', async () => {
    const c = company();
    c.at.many = async (store, ...put) => {
      await store.putRecords(...put);
      await c.theirs(thing('b', 'after ours'));
      lost();
    };

    const [first, second] = await both(c);

    expect(await c.texts()).toEqual(['ours', 'after ours']);
    expect(await others(c)).toEqual(['ours']);
    expect(first.copy.before).toBe(first.copy.after);
    expect(second.copy.before).toBe(second.copy.after);
  });

  it('lets the failure stand when the answer was lost and a list does not hold its record, or cannot be read', async () => {
    const c = company();
    c.at.many = lost;
    expect(await status(both(c))).toBe(503);

    c.at.many = async (store, ...put) => {
      await store.putRecords(...put);
      c.at.get = lost;
      lost();
    };
    expect(await status(both(c))).toBe(503);
  });

  it('is a 413 where the store takes no more than one list fills, and where one list is full', async () => {
    const c = company();
    c.at.many = () => {
      throw new CStorageError(413, 'too large');
    };
    expect(await status(both(c))).toBe(413);

    const full = company();
    await full.theirs(thing('a', 'x'.repeat(LIST_MAX_BYTES - 200)));
    const add = changeAll(full.asking, [
      part(OTHERS, () => ({ put: [thing('z')], answer: null })),
      part(THINGS, () => ({ put: [thing('b')], answer: null })),
    ]);
    await expect(add).rejects.toMatchObject({ status: 413, extra: { details: LIST_FULL } });
  });

  it('writes only the list that has something to write, and nothing where neither has', async () => {
    const c = company();
    const [first, second] = await changeAll(c.asking, [
      part(THINGS, () => ({ put: [thing('a')], answer: 1 })),
      part(OTHERS, () => ({ answer: 2 })),
    ]);
    expect([first.answer, second.answer]).toEqual([1, 2]);
    expect(second.copy).toEqual({ before: '', after: '' });
    expect(await others(c)).toEqual([]);

    c.asked.length = 0;
    await changeAll(c.asking, [
      part(THINGS, () => ({ answer: null })),
      part(OTHERS, () => ({ answer: null })),
    ]);
    expect(c.asked).toEqual(['get', 'get']);
  });

  it('clears what the acts keep between the steps at the start of each try', async () => {
    const c = company();
    await c.theirs(thing('a', 'before'));
    let once = true;
    c.at.many = async () => {
      if (once) {
        once = false;
        await c.theirs(thing('b', 'theirs'));
      }
    };
    const seen: string[] = [];

    await changeAll(
      c.asking,
      [
        part(THINGS, () => {
          seen.push('step');
          return { put: [thing('a', 'ours')], answer: null };
        }),
      ],
      () => seen.push('fresh'),
    );

    expect(seen).toEqual(['fresh', 'step', 'fresh', 'step']);
  });

  it('ends with what a step throws, writing nothing, and refuses one list named twice', async () => {
    const c = company();
    const refused = changeAll(c.asking, [
      part(THINGS, () => ({ put: [thing('a')], answer: null })),
      part(OTHERS, () => {
        throw new Error('no');
      }),
    ]);
    await expect(refused).rejects.toThrow('no');
    expect(await c.texts()).toEqual([]);
    await expect(
      changeAll(c.asking, [
        part(THINGS, () => ({ answer: 1 })),
        part(THINGS, () => ({ answer: 2 })),
      ]),
    ).rejects.toThrow('a list is named twice');
  });

  it('refuses by name more lists to write than one call of writes takes, writing none, and writes as many as it takes', async () => {
    const c = company();
    const lists = (count: number) =>
      Array.from({ length: count }, (_, n) =>
        part<Thing, null>(
          { ...THINGS, name: `list ${n}`, key: (tenantId) => `tenant.${tenantId}.l${n}.list` },
          () => ({ put: [thing('a')], answer: null }),
        ),
      );

    await expect(changeAll(c.asking, lists(WRITES_PER_CALL + 1))).rejects.toThrow(
      `a write of ${WRITES_PER_CALL + 1} lists is past the ${WRITES_PER_CALL} one call to the store takes`,
    );
    expect(await c.texts()).toEqual([]);
    await expect(changeAll(c.asking, lists(WRITES_PER_CALL))).resolves.toHaveLength(
      WRITES_PER_CALL,
    );
  });

  it('asks a step that throws again where a list has moved since it was read, and ends with its throw where none moved (asking no second read), where the lists keep moving, or where the tags cannot be read', async () => {
    const c = company();
    let reads = 0;
    c.at.after = async () => {
      reads += 1;
      if (reads === 1) await c.theirs(thing('b', 'theirs'));
    };
    const asked: number[] = [];

    const answer = await changeAll(c.asking, [
      part(THINGS, (list) => {
        asked.push(list.records.length);
        if (list.records.length === 0) throw new Error('read before theirs');
        return { answer: list.records.length };
      }),
    ]);

    expect(answer[0].answer).toBe(1);
    expect(asked).toEqual([0, 1]);

    // none moved: the throw stands after one try, and the list was read once
    const quiet = company();
    await quiet.theirs(thing('a'));
    quiet.asked.length = 0;
    let tries = 0;
    await expect(
      changeAll(quiet.asking, [
        part(THINGS, () => {
          tries += 1;
          throw new Error('still');
        }),
      ]),
    ).rejects.toThrow('still');
    expect(tries).toBe(1);
    expect(quiet.asked.filter((one) => one === 'get')).toHaveLength(1);

    // always moving: ATTEMPTS tries, then the throw
    const busy = company();
    let n = 0;
    busy.at.after = async () => void (await busy.theirs(thing('x', `t${(n += 1)}`)));
    let steps = 0;
    await expect(
      changeAll(busy.asking, [
        part(THINGS, () => {
          steps += 1;
          throw new Error('always');
        }),
      ]),
    ).rejects.toThrow('always');
    expect(steps).toBe(ATTEMPTS);

    // the tags cannot be read: the throw stands
    const down = company();
    down.at.tags = () => {
      throw new Error('store down');
    };
    await expect(
      changeAll(down.asking, [
        part(THINGS, () => {
          throw new Error('first');
        }),
      ]),
    ).rejects.toThrow('first');
  });
});

describe('two lists of which one may be left as it was, where the lists read must stand', () => {
  /** Writes the second list only; what the first held as this act read it is its answer. */
  const act = (c: ReturnType<typeof company>, asked: string[], unwrittenStand?: boolean) =>
    changeAll(
      c.asking,
      [
        part(THINGS, (list) => {
          asked.push(list.records.map(({ record }) => record.text).join());
          return { answer: list.records.length };
        }),
        part(OTHERS, () => ({ put: [thing('z', 'ours')], answer: null })),
      ],
      undefined,
      unwrittenStand === undefined ? {} : { unwrittenStand },
    );
  /** Another person's save of the first list, after this act has read it, `times` times. */
  const moving = (c: ReturnType<typeof company>, times: number) => {
    let reads = 0;
    c.at.after = async () => {
      reads += 1;
      // each try reads two lists
      if (reads % 2 === 1 && reads < times * 2) await c.theirs(thing(`t${reads}`, 'theirs'));
    };
  };
  const written = async (c: ReturnType<typeof company>) =>
    (await readWhole(tenantStorage(c.store, c.id), OTHERS)).records.length;

  it('asks the tag of the list left as it was before the write, and writes where it stands', async () => {
    const c = company();
    const [first] = await act(c, [], true);
    expect(first.answer).toBe(0);
    expect(c.asked).toEqual(['get', 'get', 'tags', 'puts']);
  });

  it('reads again and asks every step again where the list left as it was moved since it was read', async () => {
    const c = company();
    moving(c, 1);
    const asked: string[] = [];

    const [first] = await act(c, asked, true);

    expect(asked).toEqual(['', 'theirs']);
    expect(first.answer).toBe(1);
    expect(await written(c)).toBe(1);
    expect(c.lines).toEqual([expect.objectContaining({ tries: 2 })]);
  });

  it('gives up after its tries as a 503 where that list moves at each, with nothing written', async () => {
    const c = company();
    moving(c, ATTEMPTS);
    const asked: string[] = [];

    expect(await status(act(c, asked, true))).toBe(503);

    expect(asked).toHaveLength(ATTEMPTS);
    expect(await written(c)).toBe(0);
  });

  it('asks no tags of a caller that does not say so, which writes over a list moved since it was read', async () => {
    for (const option of [undefined, false]) {
      const c = company();
      moving(c, 1);

      await act(c, [], option);

      expect(c.asked.filter((one) => one === 'tags')).toEqual([]);
      expect(await written(c)).toBe(1);
    }
  });

  it('asks no tags where every list read is written', async () => {
    const c = company();
    await changeAll(
      c.asking,
      [part(THINGS, () => ({ put: [thing('a')], answer: null }))],
      undefined,
      { unwrittenStand: true },
    );
    expect(c.asked).toEqual(['get', 'puts']);
  });
});

describe('a list read for a copy', () => {
  it('is not asked of the store where no write has made it, and is empty where it went after its version was read', async () => {
    const { store, id } = company();
    const read: string[] = [];
    const storage = tenantStorage(
      { ...store, getRecord: (key) => (read.push(key), store.getRecord(key)) },
      id,
    );

    expect(await readWhole(storage, THINGS)).toEqual({ records: [] });
    expect(read).toEqual([]);
    expect(await readWhole(storage, THINGS, newId())).toEqual({ records: [] });
    expect(read).toEqual([THINGS.key(id)]);
  });
});

describe('a save over the version the page read', () => {
  const save = (c: ReturnType<typeof company>, version: string, text: string) =>
    change(c.asking, THINGS, (list) =>
      saveOver(list, 'a', version, (found) => ({ ...found, text })),
    );

  it('pressed again after its answer was lost is the record as it is, with nothing written', async () => {
    const c = company();
    const read = (await c.theirs(thing('a'))).put[0].v;
    const first = await save(c, read, 'ours');
    c.asked.length = 0;

    const again = await save(c, read, 'ours');

    expect(again.put).toEqual([]);
    expect(again.answer).toEqual(first.put[0]);
    expect(again.copy).toEqual({ before: first.copy.after, after: first.copy.after });
    expect(c.asked).toEqual(['get']);
  });

  it('is the record as it is for the second of two people giving the same value at once', async () => {
    const c = company();
    const read = (await c.theirs(thing('a'))).put[0].v;
    c.at.put = async () => void (await c.theirs(thing('a', 'same')));

    const second = await save(c, read, 'same');

    expect(second.put).toEqual([]);
    expect((await readWhole(c.storage, THINGS)).records).toEqual([second.answer]);
    expect(c.asked.filter((call) => call === 'put')).toHaveLength(1);
  });

  it('is a 409 with the first’s record where the values differ, and a 404 where the record is gone', async () => {
    const c = company();
    const read = (await c.theirs(thing('a'))).put[0].v;
    const first = await save(c, read, 'first');

    const refused = await save(c, read, 'second').catch(replyFor);
    await change(c.asking, THINGS, () => ({ out: 'a', answer: null }));
    const gone = await save(c, read, 'first').catch(replyFor);

    expect(refused).toMatchObject({ status: 409, body: { current: first.put[0] } });
    expect(gone).toMatchObject({ status: 404, body: { details: RECORD_DELETED } });
  });
});

describe('the record a delete names', () => {
  const list = { records: [{ v: 'v1', record: thing('a') }] };
  const refused = (id: string, v: string) => {
    try {
      mustHold(list, id, v);
    } catch (error) {
      return replyFor(error);
    }
    return null;
  };

  it('is the one held at the version read; gone is a 404 that says so, saved since a 409 with the record as it is now', () => {
    expect(mustHold(list, 'a', 'v1')).toEqual(thing('a'));
    expect(refused('b', 'v1')).toMatchObject({ status: 404, body: { details: RECORD_DELETED } });
    expect(refused('a', 'v0')).toMatchObject({ status: 409, body: { current: list.records[0] } });
  });
});

describe('a list read', () => {
  it('asks its version each time and reads the list only where that moved; one never written is empty', async () => {
    const c = company();
    const [a, b] = [await readWhole(c.storage, THINGS), await versionOfList(c.storage, THINGS)];
    expect([a, b]).toEqual([{ records: [] }, '']);

    await c.theirs(thing('a'));
    c.asked.length = 0;
    const first = await readWhole(c.storage, THINGS);
    const again = await readWhole(c.storage, THINGS);
    expect(again).toBe(first);
    expect(c.asked).toEqual(['tags', 'get', 'tags']);

    await c.theirs(thing('a', 'moved'));
    expect((await readWhole(c.storage, THINGS)).records[0].record.text).toBe('moved');
  });

  it('is never older than the version asked: a write between the two is read, and kept under its own version', async () => {
    const c = company();
    await c.theirs(thing('a'));
    const version = await versionOfList(c.storage, THINGS);
    await c.theirs(thing('a', 'later'));

    expect((await readWhole(c.storage, THINGS, version)).records[0].record.text).toBe('later');
    c.asked.length = 0;
    expect((await readWhole(c.storage, THINGS)).records[0].record.text).toBe('later');
    expect(c.asked).toEqual(['tags']);
  });

  it('keeps the lists read last, up to its bound together: the one unused longest is read again', async () => {
    const third = 'x'.repeat(HELD_MAX_BYTES / 3);
    const companies = [company(), company(), company()];
    const read = async (c: ReturnType<typeof company>) => {
      c.asked.length = 0;
      await readWhole(c.storage, THINGS);
      return c.asked.includes('get');
    };
    const [a, b, c] = companies;
    for (const one of companies) {
      await one.store.putRecord(THINGS.key(one.id), {
        records: [{ v: 'v1', record: thing('a', third) }],
      });
    }

    expect([await read(a), await read(b), await read(a), await read(c)]).toEqual([
      true,
      true,
      false,
      true,
    ]);
    expect([await read(a), await read(c), await read(b)]).toEqual([false, false, true]);
  });
});

describe('a list whose kind has a second form', () => {
  const LATER = thingsOf(TWO_FORMS);
  /** A list stored in the first form, beside it what this version does not know. */
  async function stored() {
    const c = company();
    await c.store.putRecord(THINGS.key(c.id), {
      scale: 7,
      numbering: { 'T-': 2 },
      records: [
        { v: 'V1', note: 'beside v', record: { id: 'a', text: 'A', unknown: 1 } },
        { v: 'V2', record: { id: 'b', text: 'B', schemaVersion: FIRST } },
      ],
    });
    return c;
  }

  it('migrates at the read and makes no write: the tag stands, and nothing was put', async () => {
    const c = await stored();
    const [tag] = await c.storage.tags([LATER.key(c.id)]);

    const list = await readWhole(c.storage, LATER);

    expect(list.records.map(({ record }) => [record.later, record.schemaVersion])).toEqual([
      ['A!', SECOND],
      ['B!', SECOND],
    ]);
    expect(c.asked).not.toContain('put');
    expect(await c.storage.tags([LATER.key(c.id)])).toEqual([tag]);
  });

  it('stores every record of the list in the new form at the next save, whose neighbours keep their versions, and keeps what it does not know', async () => {
    const c = await stored();

    await change(c.asking, LATER, () => ({ put: [{ id: 'b', text: 'B2' }], answer: null }));

    const raw = (await c.store.getRecord(LATER.key(c.id)))?.data as {
      scale: number;
      records: { v: string; note?: string; record: Thing }[];
    };
    expect(raw.scale).toBe(7);
    expect(raw.records[0]).toEqual({
      v: 'V1',
      note: 'beside v',
      record: { id: 'a', text: 'A', unknown: 1, later: 'A!', schemaVersion: SECOND },
    });
    expect(raw.records[1].v).not.toBe('V2');
    expect(raw.records[1].record).toEqual({ id: 'b', text: 'B2', schemaVersion: SECOND });
  });

  it('stamps the newest form on a record it puts and leaves a version it does not know', async () => {
    const c = company();
    await change(c.asking, LATER, () => ({
      put: [thing('a'), { ...thing('b'), schemaVersion: '20270101-0000-ffff' }],
      answer: null,
    }));
    const { records } = await readWhole(c.storage, LATER);
    expect(records.map(({ record }) => record.schemaVersion)).toEqual([
      SECOND,
      '20270101-0000-ffff',
    ]);
  });

  it('writes once for a save pressed twice', async () => {
    const c = await stored();
    const { records } = await readWhole(c.storage, LATER);
    const { v } = records[0];
    const save = () =>
      change(c.asking, LATER, (list) =>
        saveOver(list, 'a', v, (found) => ({ ...found, text: 'A2' })),
      );
    await save();
    const puts = c.asked.filter((one) => one === 'put').length;
    await save();
    expect(c.asked.filter((one) => one === 'put')).toHaveLength(puts);
  });

  it('own-statuses#2: lets a step read the list of another part, and refuses a list that is no part of the write', async () => {
    const c = company();
    await c.theirs(thing('a', 'held'));
    let read = '';
    const [, second] = await changeAll(c.asking, [
      part(OTHERS, (_list, lookup) => {
        read = lookup(THINGS).records[0].record.text;
        return { put: [thing('z')], answer: null };
      }),
      part(THINGS, () => ({ answer: 1 })),
    ]);
    expect([read, second.answer]).toEqual(['held', 1]);

    await expect(
      changeAll(c.asking, [
        part(OTHERS, (_list, lookup) => {
          lookup({ ...THINGS, key: () => 'elsewhere' });
          return { answer: 1 };
        }),
      ]),
    ).rejects.toThrow('no part of the write');
  });
});

describe('what stands beside a record', () => {
  async function held() {
    const c = company();
    await c.theirs(thing('a'));
    await c.theirs(thing('b'));
    const beside = (note: string) =>
      change(c.asking, THINGS, (list) => {
        const found = list.records[0] as { memos?: string[] };
        return {
          beside: { id: 'a', fields: { memos: [...(found.memos ?? []), note] } },
          answer: null,
        };
      });
    const raw = async () => (await c.store.getRecord(THINGS.key(c.id)))!.data;
    return { ...c, beside, raw };
  }

  it('is written with the record’s version as it was, and a save of the record keeps it and answers it', async () => {
    const c = await held();
    const [before] = (await readWhole(c.storage, THINGS)).records;

    const written = await c.beside('n');

    expect(written.put).toEqual([]);
    expect(written.copy.after).not.toBe(written.copy.before);
    expect((await readWhole(c.storage, THINGS)).records[0]).toEqual({ ...before, memos: ['n'] });
    const saved = await change(c.asking, THINGS, () => ({ put: [thing('a', 'A2')], answer: null }));
    expect(saved.put).toMatchObject([{ record: { id: 'a', text: 'A2' }, memos: ['n'] }]);
    expect((await readWhole(c.storage, THINGS)).records[0]).toEqual(saved.put[0]);
  });

  it('writes a list that holds nothing beside its records as before, byte for byte', async () => {
    const c = await held();
    const before = JSON.stringify(await c.raw());
    const { records } = await readWhole(c.storage, THINGS);

    const saved = await change(c.asking, THINGS, () => ({ put: [thing('a', 'A2')], answer: null }));

    expect(JSON.stringify(await c.raw())).toBe(
      before.replace(
        JSON.stringify(records[0]),
        JSON.stringify({ v: saved.put[0].v, record: saved.put[0].record }),
      ),
    );
  });

  it('is refused with a 413 where it would take the list past its bound, and is still taken off a list past it', async () => {
    const c = await held();
    const memo = 'm'.repeat(1000);
    await c.beside(memo);
    await c.beside(memo);
    // a save may take the list past the bound: only what adds is refused
    await c.theirs(thing('b', 'x'.repeat(LIST_MAX_BYTES - 500)));

    await expect(c.beside('n')).rejects.toMatchObject({
      status: 413,
      extra: { details: LIST_FULL },
    });
    await change(c.asking, THINGS, () => ({
      beside: { id: 'a', fields: { memos: [memo] } },
      answer: null,
    }));

    const [first] = (await readWhole(c.storage, THINGS)).records as { memos?: string[] }[];
    expect(first.memos).toEqual([memo]);
  });

  it('lands both of two written at once', async () => {
    const c = await held();

    await Promise.all([c.beside('một'), c.beside('hai')]);

    const [first] = (await readWhole(c.storage, THINGS)).records as { memos?: string[] }[];
    expect([...first.memos!].sort()).toEqual(['hai', 'một']);
  });

  it('is found written where the store’s answer was lost, and one taken off too', async () => {
    const c = await held();
    c.at.put = async (store, ...put) => {
      await store.putRecord(...put);
      return lost();
    };

    await expect(c.beside('n')).resolves.toMatchObject({ answer: null });
    await expect(
      change(c.asking, THINGS, () => ({
        beside: { id: 'a', fields: { memos: undefined } },
        answer: null,
      })),
    ).resolves.toMatchObject({ answer: null });
    const [first] = (await readWhole(c.storage, THINGS)).records as { memos?: string[] }[];
    expect(first.memos).toBeUndefined();
  });

  it('lets the failure stand where the answer was lost and the record it was written beside is gone', async () => {
    const c = await held();
    c.at.put = async (store, ...put) => {
      await store.putRecord(...put);
      c.at.put = undefined;
      await change(c.asking, THINGS, () => ({ out: 'a', answer: null }));
      return lost();
    };

    await expect(c.beside('n')).rejects.toThrow('did not answer');
  });
});
