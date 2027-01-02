import { isDeepStrictEqual } from 'node:util';
import {
  ATTEMPTS,
  CStorageError,
  type CopyMoved,
  LIST_FULL,
  RECORD_DELETED,
  type RecordKind,
  stamped,
  WRITES_PER_CALL,
} from '@credo/shared';
import type { z } from 'zod';
import { conflict, HttpError } from '../errors';
import { newVersion } from '../ids';
import { parsed, type RecordStore, rewrite, type TenantStorage } from './records';

/** A record as its list keeps it, with its version, made anew at each save of it. */
export type Doc<R> = { v: string; record: R };
/** A list as it is stored: one record, its tag the list's version. */
export type Whole<R> = {
  numbering?: Record<string, number> | undefined;
  records: Doc<R>[];
};

/** One kind of list a company keeps whole. */
export type WholeList<R extends { id: string }> = {
  /** The list in a fault and in the log, which name it and never a record of it. */
  name: string;
  /** The forms of its records: each one written is stamped with the newest (`stamped`). */
  kind: RecordKind;
  key: (tenantId: string) => string;
  schema: z.ZodType<Whole<R>>;
};

/** How many lists are read from the store side by side. */
export const READ_TOGETHER = 8;

/** The largest list a record may still be added to, as text: under what one write to the store takes,
 * so that the records a full list holds can still be changed. */
export const LIST_MAX_BYTES = 8 * 1024 * 1024;
/** The most the lists held take together, as text. */
export const HELD_MAX_BYTES = 32 * 1024 * 1024;

/** A list's size as text. */
export const sizeOf = (list: object) => Buffer.byteLength(JSON.stringify(list));
/** A list no write has made yet, whose version is `''`. */
const noneOf = <R extends { id: string }>(of: WholeList<R>) => of.schema.parse({ records: [] });

/** The list read from the store with its tag; before its first write it is empty and has none. */
async function readNow<R extends { id: string }>(
  storage: TenantStorage,
  of: WholeList<R>,
): Promise<{ tag: string | null; list: Whole<R> }> {
  const found = await storage.getRecord(of.key(storage.tenantId));
  if (!found) return { tag: null, list: noneOf(of) };
  return { tag: found.tag, list: parsed(of.schema, `the ${of.name}`, found) };
}

/** The lists this process last read, the longest unused first. One is used only while the store
 * still gives its tag, and a key names its company, so a list is never stale and never another's.
 * Whoever is handed one changes nothing in it. */
const held = new Map<string, { tag: string; bytes: number; list: object }>();

function hold(key: string, tag: string, list: object) {
  held.delete(key);
  held.set(key, { tag, bytes: sizeOf(list), list });
  let bytes = 0;
  for (const one of held.values()) bytes += one.bytes;
  for (const [oldest, one] of held) {
    if (bytes <= HELD_MAX_BYTES) return;
    held.delete(oldest);
    bytes -= one.bytes;
  }
}

/** The list's version now: its record's tag, `''` before its first write. */
export async function versionOfList<R extends { id: string }>(
  storage: TenantStorage,
  of: WholeList<R>,
) {
  const [tag] = await storage.tags([of.key(storage.tenantId)]);
  return tag;
}

/** The list as it stands, for a reader: its version is asked first (or given, by a caller who just
 * asked), and the list read only where there is one and this process does not hold it at that version. */
export async function readWhole<R extends { id: string }>(
  storage: TenantStorage,
  of: WholeList<R>,
  version?: string,
): Promise<Whole<R>> {
  const key = of.key(storage.tenantId);
  const tag = version ?? (await versionOfList(storage, of));
  if (tag === '') return noneOf(of);
  const kept = held.get(key);
  if (kept && kept.tag === tag) {
    held.delete(key);
    held.set(key, kept);
    return kept.list as Whole<R>;
  }
  const now = await readNow(storage, of);
  if (now.tag) hold(key, now.tag, now.list);
  return now.list;
}

/** The records of every one of these lists that exists, in the lists' order: their versions are asked together
 * (the store's client asks them as many at a time as the store takes), and only the lists that exist and that this
 * process does not hold at that version are read, {@link READ_TOGETHER} side by side. */
export async function readThere<R extends { id: string }>(
  storage: TenantStorage,
  lists: readonly WholeList<R>[],
): Promise<R[]> {
  const tags = await storage.tags(lists.map((list) => list.key(storage.tenantId)));
  const there = lists.flatMap((list, n) => (tags[n] === '' ? [] : [{ list, tag: tags[n] }]));
  const records: R[] = [];
  for (let at = 0; at < there.length; at += READ_TOGETHER) {
    const read = await Promise.all(
      there.slice(at, at + READ_TOGETHER).map(({ list, tag }) => readWhole(storage, list, tag)),
    );
    records.push(...read.flatMap((list) => list.records.map(({ record }) => record)));
  }
  return records;
}

/** The record of an id with its version; gone, a 404 that says so. */
export function mustFind<R extends { id: string }>(list: Whole<R>, id: string) {
  const found = list.records.find(({ record }) => record.id === id);
  if (!found) throw new HttpError(404, 'Not found', { details: RECORD_DELETED });
  return found;
}

/** The record a delete names, at the version the page read it at: gone, a 404 that says so; saved
 * since, a 409 with the record as it is now. */
export function mustHold<R extends { id: string }>(list: Whole<R>, id: string, version: string) {
  const found = mustFind(list, id);
  if (found.v !== version) throw conflict(found);
  return found.record;
}

/** The record a write of a list also wrote, with how its list moved, as an answer carries it; none where
 * the list was left as it was. */
export const movedOf = <R>({ put: [doc], copy }: Changed<R, unknown>) =>
  doc ? { ...doc, copy } : null;

/** The list of a part of the same act, as it was read: a step may read what another list holds, never
 * change it. */
export type Lookup = <S extends { id: string }>(of: WholeList<S>) => Whole<S>;

/** A record's entry as an answer carries it, by what the reply's schema names: its version, the record and an
 * order's memos. What else the store holds beside them, which this version does not know, stays in the store. */
export function answered<D extends Doc<unknown>>(doc: D): D {
  const { v, record, memos } = doc as D & { memos?: unknown };
  return { v, record, ...(memos === undefined ? {} : { memos }) } as unknown as D;
}

/** What one act does to a list: the records it puts, each in the place of the one of its id or after
 * the last; or the one it takes out, by its id; the last numbers given, once
 * it has drawn one; and what the act answers. With nothing of the first three, nothing is written. */
export type Step<R, A> = {
  put?: R[];
  /** Fields written beside the record of the id, in its entry, whose version stays. `landed` tells from that
   * entry, read after the store's answer was lost, that the act's own change stands, where another may have
   * changed the fields since; without it they must be as written. */
  beside?: { id: string; fields: object; landed?: (entry: object) => boolean };
  out?: string;
  numbering?: Record<string, number>;
  answer: A;
};
export type Changed<R, A> = { answer: A; put: Doc<R>[]; copy: CopyMoved };

/** A save's step: the record `next` makes from the one held, over the version the page read, answered
 * with the one it was made from. A record saved since is a 409 as {@link mustHold} says, unless it
 * already stands as this save would leave it: the save pressed again after its answer was lost, or two
 * people giving the same values. Then nothing is written, and the answer is the record as it is. */
export function saveOver<R extends { id: string }>(
  list: Whole<R>,
  id: string,
  version: string,
  next: (found: R) => R,
): Step<R, Doc<R>> {
  const found = mustFind(list, id);
  const record = next(found.record);
  if (found.v === version) return { put: [record], answer: found };
  if (isDeepStrictEqual(record, found.record)) return { answer: found };
  throw conflict(found);
}

/** What an act hands in of its request: the company's client, and the log a line of a list tried again
 * goes to. */
export type Asking = {
  storage: TenantStorage;
  log: { info: (fields: object, message: string) => void };
};

/** What an act decided for one list, from the list as read: the answer, the records it put (each with its
 * new version) and the list to write over the tag read, none where nothing is to be written. */
type Plan<R extends { id: string }, A> = {
  done: Changed<R, A>;
  out: string | undefined;
  beside: Step<R, A>['beside'];
  made: string[];
  next: Whole<R> | null;
};

/** `step` asked of the list read at `tag`, and what it says made into the list to write: its records
 * stamped and put in the place of their ids or last, the one taken out gone, the numbers given. */
function planned<R extends { id: string }, A>(
  of: WholeList<R>,
  { tag, list }: { tag: string | null; list: Whole<R> },
  step: (list: Whole<R>) => Step<R, A>,
): Plan<R, A> {
  const { put = [], beside, out, numbering = list.numbering, answer } = step(list);
  const records = new Map(list.records.map((one) => [one.record.id, one]));
  // What a doc holds beside `v` and its record, this version's memos and what it does not know, stays through its
  // save; the answer carries only what `answered` keeps.
  const made = put.map((record) => ({
    ...records.get(record.id),
    v: newVersion(),
    record: stamped(of.kind, record),
  }));
  const done = { answer, put: made.map(answered), copy: { before: tag ?? '', after: tag ?? '' } };
  const ids = made.map(({ v }) => v);
  if (made.length === 0 && out === undefined && beside === undefined)
    return { done, out, beside, made: ids, next: null };
  for (const one of made) records.set(one.record.id, one);
  if (beside) records.set(beside.id, { ...records.get(beside.id)!, ...beside.fields });
  if (out !== undefined) records.delete(out);
  // What this version does not know of the list is kept: it starts from the list read.
  const next: Whole<R> = {
    ...list,
    ...(numbering ? { numbering } : {}),
    records: [...records.values()],
  };
  // Refused only where the list grows: a record added, or what stands beside one.
  const grown = records.size > list.records.length || (beside && sizeOf(next) > sizeOf(list));
  if (grown && sizeOf(next) > LIST_MAX_BYTES) {
    throw new HttpError(413, 'The list is full', { details: LIST_FULL });
  }
  return { done, out, beside, made: ids, next };
}

/** Whether a write of the plan landed, read from the list as it stands: it holds a version made for it, or
 * no longer the record taken out, or beside one what was written there, as the step tells it (`landed`) or
 * field for field. */
const landed = <R extends { id: string }>(
  { out, beside, made }: { out?: string; beside?: Step<R, unknown>['beside']; made: string[] },
  now: Whole<R>,
) => {
  if (out !== undefined) return !now.records.some(({ record }) => record.id === out);
  if (beside === undefined) return now.records.some(({ v }) => made.includes(v));
  const found: Record<string, unknown> | undefined = now.records.find(
    ({ record }) => record.id === beside.id,
  );
  if (found === undefined) return false;
  if (beside.landed) return beside.landed(found);
  return Object.entries(beside.fields).every(([name, value]) =>
    isDeepStrictEqual(found[name], value),
  );
};

/**
 * A list changed in place, the one way it is written: it is read whole, `step` says what to do to it,
 * and it is written over the tag read. A list another write moved meanwhile is read again and `step`
 * asked again, so two people saving two records both succeed, and `step` decides about its own record
 * alone; moved at every try, it is a 503 ({@link rewrite}). What `step` throws ends the act.
 *
 * A write whose answer was lost is looked for: the list is read again, and it landed where it holds a
 * version made for it, or no longer the record taken out; else the failure stands.
 */
export async function change<R extends { id: string }, A>(
  { storage, log }: Asking,
  of: WholeList<R>,
  step: (list: Whole<R>) => Step<R, A>,
): Promise<Changed<R, A>> {
  let tries = 0;
  let last!: { list: Whole<R>; plan: Plan<R, A> };

  const putRecord: RecordStore['putRecord'] = async (key, next, ifTag) => {
    try {
      const put = await storage.putRecord(key, next, ifTag);
      if (put !== 'moved') last.plan.done.copy.after = put.tag;
      return put;
    } catch (error) {
      const now = await readNow(storage, of).catch(() => null);
      if (!now?.tag || !landed(last.plan, now.list)) throw error;
      // Another write may have come after this one, so no copy is told it has reached this tag.
      last.plan.done.copy = { before: now.tag, after: now.tag };
      return { tag: now.tag };
    }
  };

  try {
    return await rewrite(
      { putRecord },
      of.key(storage.tenantId),
      () => readNow(storage, of),
      (read) => {
        tries += 1;
        const plan = planned(of, read, step);
        last = { list: read.list, plan };
        return plan.next ? { next: plan.next, answer: plan.done } : { answer: plan.done };
      },
      `the ${of.name} moved on each of ${ATTEMPTS} tries`,
    );
  } finally {
    if (tries > 1) {
      const { list } = last;
      log.info(
        { list: of.name, records: list.records.length, bytes: sizeOf(list), tries },
        'a list moved under a write, which was tried again',
      );
    }
  }
}

/** One list of a {@link changeAll}: what it reads and what it plans, with the list's own types kept
 * inside. */
export type Part<R extends { id: string }, A> = {
  /** The list in a fault and in the log. */
  readonly name: string;
  readonly key: (tenantId: string) => string;
  /** The list read now, ready to be planned by its step. */
  readonly read: (storage: TenantStorage) => Promise<{
    tag: string | null;
    records: number;
    bytes: number;
    list: Whole<R>;
    plan: (lookup: Lookup) => Plan<R, A> & {
      /** The tag the list holds now where this plan's write landed, else null (or the list unreadable). */
      stands: () => Promise<string | null>;
    };
  }>;
};

/** A list of {@link changeAll} and the step over it, as {@link change} takes them. */
export const part = <R extends { id: string }, A>(
  of: WholeList<R>,
  step: (list: Whole<R>, lookup: Lookup) => Step<R, A>,
): Part<R, A> => ({
  name: of.name,
  key: of.key,
  read: async (storage) => {
    const read = await readNow(storage, of);
    return {
      tag: read.tag,
      records: read.list.records.length,
      bytes: sizeOf(read.list),
      list: read.list,
      plan: (lookup) => {
        const plan = planned(of, read, (list) => step(list, lookup));
        return {
          ...plan,
          stands: async () => {
            const now = await readNow(storage, of).catch(() => null);
            return now?.tag && landed(plan, now.list) ? now.tag : null;
          },
        };
      },
    };
  },
});

/** What {@link changeAll} gives for each part, in the order given. */
export type ChangedAll<P extends readonly Part<{ id: string }, unknown>[]> = {
  [K in keyof P]: P[K] extends Part<infer R, infer A> ? Changed<R, A> : never;
};

/**
 * Several lists changed together, as {@link change} changes one: every list is read, each part's step is
 * asked of its list (in the order given, so a later step may read what an earlier one left in a variable
 * of the act, which `fresh` clears at the start of each try), and every list that has something to write is written in one call to the store, each over
 * the tag read, so that all of them land or none does. A list moved meanwhile is read again and every
 * step asked again, {@link ATTEMPTS} times at most, then a 503 (a step that throws while a list has moved since
 * it was read is asked again so too); the writes together past what the store
 * takes in bytes are a 413 as one list full is, and more lists to write than {@link WRITES_PER_CALL} are
 * refused by name, for the caller to write in batches. What a step throws ends the act with nothing written.
 *
 * A call whose answer was lost is looked for in every list it wrote: it landed where each holds a version
 * made for it (or no longer the record taken out), else the failure stands.
 *
 * The store checks the tags of the lists written alone. With `unwrittenStand`, for an act whose writes rest on a list
 * it may leave as it was, that list must still be at the tag it was read at when the write is about to be made: its
 * tag is asked, and where it moved the try counts as one the store refused. A write landing after the tags are asked
 * is noticed only where it also moves a list this one writes.
 */
export async function changeAll<const P extends readonly Part<{ id: string }, unknown>[]>(
  { storage, log }: Asking,
  parts: P,
  fresh: () => void = () => undefined,
  { unwrittenStand = false }: { unwrittenStand?: boolean } = {},
): Promise<ChangedAll<P>> {
  const keys = parts.map(({ key }) => key(storage.tenantId));
  if (new Set(keys).size !== keys.length) throw new Error('a list is named twice in one write');
  const names = parts.map(({ name }) => name).join(' and the ');
  let tries = 0;
  let held = { records: 0, bytes: 0 };
  try {
    for (;;) {
      tries += 1;
      const reads = await Promise.all(parts.map(({ read }) => read(storage)));
      fresh();
      held = {
        records: reads.reduce((all, one) => all + one.records, 0),
        bytes: reads.reduce((all, one) => all + one.bytes, 0),
      };
      const lists = new Map(keys.map((key, at) => [key, reads[at].list]));
      const lookup: Lookup = <S extends { id: string }>(of: WholeList<S>) => {
        const list = lists.get(of.key(storage.tenantId));
        if (!list) throw new Error('a list is read that is no part of the write');
        return list as unknown as Whole<S>;
      };
      let plans: ReturnType<(typeof reads)[number]['plan']>[];
      try {
        plans = reads.map((read) => read.plan(lookup));
      } catch (error) {
        // The lists are read side by side, not as one picture: a step that refuses over a list moved since
        // another was read is asked again over lists read anew, and what it says then is the answer. Only
        // the tags are asked, so a refusal over lists that stand is thrown at once.
        const now = await storage.tags(keys).catch(() => null);
        const moved = now?.some((tag, at) => tag !== (reads[at].tag ?? ''));
        if (!moved || tries >= ATTEMPTS) throw error;
        continue;
      }
      const written = plans.flatMap((plan, at) => (plan.next ? [{ plan, at }] : []));
      const answers = plans.map(({ done }) => done) as ChangedAll<P>;
      if (written.length === 0) return answers;
      if (written.length > WRITES_PER_CALL) {
        throw new Error(
          `a write of ${written.length} lists is past the ${WRITES_PER_CALL} one call to the store takes`,
        );
      }
      const writes = written.map(({ plan, at }) => ({
        key: keys[at],
        data: plan.next,
        ifTag: reads[at].tag,
      }));
      const unwritten = unwrittenStand ? plans.flatMap((plan, at) => (plan.next ? [] : [at])) : [];
      const stale =
        unwritten.length > 0 &&
        (await storage.tags(unwritten.map((at) => keys[at]))).some(
          (tag, n) => tag !== (reads[unwritten[n]].tag ?? ''),
        );
      const put = stale
        ? ('moved' as const)
        : await storage.putRecords(writes).catch(async (error: unknown) => {
            if (error instanceof CStorageError && error.status === 413) {
              throw new HttpError(413, 'The list is full', { details: LIST_FULL });
            }
            const now = await Promise.all(written.map(({ plan }) => plan.stands()));
            if (now.some((tag) => tag === null)) throw error;
            // Another write may have come after this one, so no copy is told it has reached these tags.
            written.forEach(({ plan }, n) => {
              plan.done.copy = { before: now[n]!, after: now[n]! };
            });
            return 'landed' as const;
          });
      if (put !== 'moved') {
        if (put !== 'landed')
          written.forEach(({ plan }, n) => (plan.done.copy.after = put.tags[n]));
        return answers;
      }
      if (tries >= ATTEMPTS)
        throw new CStorageError(412, `the ${names} moved on each of ${ATTEMPTS} tries`);
    }
  } finally {
    if (tries > 1) {
      log.info(
        { list: names, ...held, tries },
        'a list moved under a write, which was tried again',
      );
    }
  }
}
