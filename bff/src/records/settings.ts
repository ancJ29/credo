import {
  ATTEMPTS,
  documentSetupSchema,
  firstSetupPartSchema,
  lineSchema,
  listSetupSchema,
  pressesSchema,
  recordKeys,
  settingsShownSchema,
  signInMethodsSchema,
  staffSwitchesSchema,
  storedOf,
  storedStaffSetupSchema,
  tenantConfigSchema,
} from '@credo/shared';
import type { z } from 'zod';
import { newVersion } from '../ids';
import { rewrite, type TenantStorage } from './records';

/** What a company is, in one record under one tag: its look, staff setup, switches, ways to sign in
 * and groups shown, each a part `{ v, record }`. A part is read tolerantly (`storedOf`): a field this
 * version does not know is kept, and a limit tightened since is not checked again. */
const PARTS = {
  config: { schema: storedOf(tenantConfigSchema), fault: 'the settings do not parse' },
  'staff-setup': {
    schema: storedOf(storedStaffSetupSchema),
    fault: 'the staff setup record does not parse',
  },
  'staff-switches': {
    schema: storedOf(staffSwitchesSchema),
    fault: 'the staff switches do not parse',
  },
  'signin-methods': {
    schema: storedOf(signInMethodsSchema),
    fault: 'the sign-in methods do not parse',
  },
  'customer-setup': {
    schema: storedOf(listSetupSchema),
    fault: 'the customer setup does not parse',
  },
  'product-setup': {
    schema: storedOf(listSetupSchema),
    fault: 'the product setup does not parse',
  },
  'order-fields': {
    schema: storedOf(listSetupSchema),
    fault: 'the order fields do not parse',
  },
  'delivery-fields': {
    schema: storedOf(listSetupSchema),
    fault: 'the delivery fields do not parse',
  },
  'order-setup': {
    schema: storedOf(documentSetupSchema),
    fault: 'the order setup does not parse',
  },
  'delivery-setup': {
    schema: storedOf(documentSetupSchema),
    fault: 'the delivery setup does not parse',
  },
  'settings-shown': {
    schema: storedOf(settingsShownSchema),
    fault: 'the groups shown do not parse',
  },
  // an older company's `flow` part (statuses, moves and rules) stays in its record and is never read
  line: { schema: storedOf(lineSchema), fault: 'the line of steps does not parse' },
  presses: { schema: storedOf(pressesSchema), fault: 'who presses does not parse' },
  'first-setup': {
    schema: storedOf(firstSetupPartSchema),
    fault: 'the first setup does not parse',
  },
} as const;

export type PartName = keyof typeof PARTS;
/** A part's record as this version reads it. */
export type PartRecord<N extends PartName> = z.output<(typeof PARTS)[N]['schema']>;
/** A part as the record keeps it: the record, and the version made anew at each save of it. */
type Part<N extends PartName> = { v: string; record: PartRecord<N> };

/** What a write of a part answers: `moved` where the part is no longer at the version the page read,
 * else the version it now holds. */
export type Written = 'moved' | { version: string };

/** Whether a value is a plain object, as a record and its parts are. */
export const plain = (data: unknown): data is Record<string, unknown> =>
  typeof data === 'object' && data !== null && !Array.isArray(data);

const asRecord = (data: unknown) => {
  if (!plain(data)) throw new Error('the settings record does not parse');
  return data;
};

/** The settings record as it stands: its tag, and a reader of one part, which checks that part alone.
 * A part not there is null; one that does not parse is a fault naming the part, never the key. */
export type Settings = {
  tag: string;
  part: <N extends PartName>(name: N) => Part<N> | null;
};

/** The company's one settings record, one read; null where it has none. */
export async function readSettings(storage: TenantStorage): Promise<Settings | null> {
  const found = await storage.getRecord(recordKeys.tenant(storage.tenantId).settings);
  return found ? settingsOf(found) : null;
}

/** A settings record as it was read, with a reader of its parts. */
function settingsOf(found: { tag: string; data: unknown }): Settings {
  const raw = asRecord(found.data);
  return {
    tag: found.tag,
    part: <N extends PartName>(name: N): Part<N> | null => {
      const held = raw[name];
      if (held === undefined) return null;
      const { schema, fault } = PARTS[name];
      const doc = plain(held) ? held : null;
      const record = doc && typeof doc.v === 'string' ? schema.safeParse(doc.record) : null;
      if (!doc || !record?.success) throw new Error(fault);
      return { v: doc.v as string, record: record.data as PartRecord<N> };
    },
  };
}

/** The record of a company being made: the parts it starts with, each at a version of its own. */
export function newSettings(parts: { [N in PartName]?: PartRecord<N> }) {
  return Object.fromEntries(
    Object.entries(parts).map(([name, record]) => [name, { v: newVersion(), record }]),
  );
}

/**
 * The one write of a part once a company is made, over the version the page read (`null`: none saved
 * yet). Every company is made with its record (`newSettings`), so a company with none is not made, or
 * is on another box than its line names: the write is `moved` and nothing is written, never a record
 * made of one part, which the delete's guard would take for the company's own. Else the record is read;
 * a part no longer at that version is `moved`; else the record is written
 * as it was read, over its tag, with that part alone replaced: another part, broken or one this
 * version does not know, stays as it was. A tag lost, because another part was saved meanwhile, is
 * read again and tried again, {@link ATTEMPTS} times, then a fault (a 503).
 */
export async function writePart<N extends PartName>(
  storage: TenantStorage,
  name: N,
  record: PartRecord<N>,
  version: string | null,
): Promise<Written> {
  const key = recordKeys.tenant(storage.tenantId).settings;
  return await rewrite<{ tag: string; data: unknown } | null, Written>(
    storage,
    key,
    () => storage.getRecord(key),
    (held) => {
      if (!held) return { answer: 'moved' };
      const raw = asRecord(held.data);
      const was = raw[name];
      // A part that holds no readable version is never written over, as one at another version is not.
      const now =
        was === undefined ? null : plain(was) && typeof was.v === 'string' ? was.v : false;
      if (now !== version) return { answer: 'moved' };
      const next = newVersion();
      return {
        next: { ...raw, [name]: { ...(plain(was) ? was : {}), v: next, record } },
        answer: { version: next },
      };
    },
    `the settings moved on each of ${ATTEMPTS} tries`,
  );
}

/** What a {@link writeParts} step decides: the parts to write over the record as it was read (each is
 * made anew at a version of its own, the others stay as they are), with the answer; or only the answer,
 * where nothing is to be written. */
export type PartsStep<A> =
  { parts: { [N in PartName]?: PartRecord<N> }; answer: A } | { answer: A };

/**
 * Parts of the settings record read, judged and written at once, in one write over the one tag: the
 * way two parts change together, or one part changes only where another is as it was. `step` is given the
 * record as it stands (null where the company has none, which is never written) and says what to write; a
 * tag lost, because another part was saved meanwhile, reads the record again and asks `step` again,
 * {@link ATTEMPTS} times, then a fault (a 503). Every part `step` leaves out stays as it was, broken or
 * one this version does not know.
 */
export async function writeParts<A>(
  storage: TenantStorage,
  step: (settings: Settings | null) => PartsStep<A> | Promise<PartsStep<A>>,
): Promise<A> {
  const key = recordKeys.tenant(storage.tenantId).settings;
  return await rewrite<{ tag: string; data: unknown } | null, A>(
    storage,
    key,
    () => storage.getRecord(key),
    async (held) => {
      const done = await step(held ? settingsOf(held) : null);
      if (!held || !('parts' in done)) return { answer: done.answer };
      const raw = asRecord(held.data);
      const next = { ...raw };
      for (const [name, record] of Object.entries(done.parts)) {
        const was = raw[name];
        next[name] = { ...(plain(was) ? was : {}), v: newVersion(), record };
      }
      return { next, answer: done.answer };
    },
    `the settings moved on each of ${ATTEMPTS} tries`,
  );
}
