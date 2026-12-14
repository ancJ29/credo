import { isDeepStrictEqual } from 'node:util';
import {
  ATTEMPTS,
  CLOSED_DAY_KIND,
  type CopyMoved,
  LIST_FULL,
  RECORD_DELETED,
  type RecordKind,
  type Reconciliation,
  stamped,
} from '@credo/shared';
import type { z } from 'zod';
import { conflict, HttpError } from '../errors';
import { newVersion } from '../ids';
import { parsed, type RecordStore, rewrite, type TenantStorage } from './records';

/** A record as its list keeps it, with its version, made anew at each save of it. */
export type Doc<R> = { v: string; record: R };
/** A list as it is stored: one record, its tag the list's version. A day's deliveries hold the drivers'
 * days closed beside their requests; no other list has any. */
export type Whole<R> = {
  numbering?: Record<string, number> | undefined;
  records: Doc<R>[];
  closed?: Doc<Reconciliation>[];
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

/** The largest list a record may still be added to, as text: under what one write to the store takes
 * (10 MiB), so that the records a full list holds can still be changed. */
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

/** What one act does to a list: the records it puts, each in the place of the one of its id or after
 * the last; or the one it takes out, by its id; a driver's day it closes; the last numbers given, once
 * it has drawn one; and what the act answers. With nothing of the first three, nothing is written. */
export type Step<R, A> = {
  put?: R[];
  out?: string;
  close?: Reconciliation;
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
  let last!: { list: Whole<R>; out: string | undefined; made: string[]; done: Changed<R, A> };

  const landed = ({ records, closed = [] }: Whole<R>) =>
    last.out === undefined
      ? [...records, ...closed].some(({ v }) => last.made.includes(v))
      : !records.some(({ record }) => record.id === last.out);

  const putRecord: RecordStore['putRecord'] = async (key, next, ifTag) => {
    try {
      const put = await storage.putRecord(key, next, ifTag);
      if (put !== 'moved') last.done.copy.after = put.tag;
      return put;
    } catch (error) {
      const now = await readNow(storage, of).catch(() => null);
      if (!now?.tag || !landed(now.list)) throw error;
      // Another write may have come after this one, so no copy is told it has reached this tag.
      last.done.copy = { before: now.tag, after: now.tag };
      return { tag: now.tag };
    }
  };

  try {
    return await rewrite(
      { putRecord },
      of.key(storage.tenantId),
      () => readNow(storage, of),
      ({ tag, list }) => {
        tries += 1;
        const { put = [], out, close, numbering = list.numbering, answer } = step(list);
        const made = put.map((record) => ({ v: newVersion(), record: stamped(of.kind, record) }));
        const closing = close ? [{ v: newVersion(), record: stamped(CLOSED_DAY_KIND, close) }] : [];
        const done = { answer, put: made, copy: { before: tag ?? '', after: tag ?? '' } };
        last = { list, out, made: [...made, ...closing].map(({ v }) => v), done };
        if (last.made.length === 0 && out === undefined) return { answer: done };
        const records = new Map(list.records.map((one) => [one.record.id, one]));
        // What a doc holds beside `v` and its record, which this version does not know, stays through its save.
        for (const one of made)
          records.set(one.record.id, { ...records.get(one.record.id), ...one });
        if (out !== undefined) records.delete(out);
        // What this version does not know of the list is kept: it starts from the list read.
        const next: Whole<R> = {
          ...list,
          ...(numbering ? { numbering } : {}),
          records: [...records.values()],
          ...(list.closed ? { closed: [...list.closed, ...closing] } : {}),
        };
        if (records.size > list.records.length && sizeOf(next) > LIST_MAX_BYTES) {
          throw new HttpError(413, 'The list is full', { details: LIST_FULL });
        }
        return { next, answer: done };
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
