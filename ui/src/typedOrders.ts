import type { KeyValue } from './copies';
import { type HeldScope, orderPhotos, queued, scopeKey, visitOf } from './heldPhotos';
import type { OwnTexts } from './ownTexts';
import { areStrings, isBoxes, isObject } from './parts/orderBoxes';
import type { FormBoxes } from './parts/orderFormState';

/** How long after its last change what was typed on an order stays on the device: an order typed on a Friday evening is
 * there on Monday. */
export const TYPED_MS = 3 * 24 * 60 * 60 * 1000;

/** What every key of a typed order begins with. */
const PREFIX = 'typed';

/** The boxes of an order's form as they are kept: ids and what was typed, never a name, a phone or a price of a listed
 * record. The order's day is none while nobody chose one. */
export type TypedBoxes = Omit<FormBoxes, 'orderedOn' | 'extra'> & {
  orderedOn: string | null;
  /** The company's own fields as typed, the changed ones alone. */
  own: OwnTexts;
};

export type TypedForm = {
  boxes: TypedBoxes;
  /** The add row: a product chosen or a text and a quantity typed, not a line yet. */
  addRow: { productId: string; productText: string; quantityText: string };
  urgent: boolean;
  /** The grid open on a product's line: its boxes as typed. None while it is closed. */
  grid?: OpenGrid;
  /** The language the quantity, the grid's figures and the own numbers were typed in. */
  language: string;
  /** The last change. */
  at: number;
  /** The order this one is a copy of, and its note while nobody has typed over it. */
  copy?: { id: string; number: string; note?: CarriedNote };
  /** A new order's id once pressed: a press again is the same order. */
  orderId?: string;
  /** An edit of a saved order: the version and the boxes it was drawn from. */
  from?: { v: string; boxes: TypedBoxes };
};

/** A copied order's note and whom it was written for: it leaves the box while another buyer is chosen. */
export type CarriedNote = {
  text: string;
  /** '' for a walk-in buyer, who is told by `name` or `phone`. */
  customerId: string;
  name?: string;
  phone?: string;
};

/** A grid left open: the product and each box's text, by the box's combination. */
export type OpenGrid = { productId: string; texts: Record<string, string> };

/** What a form hands over to be kept: the store stamps the time. */
export type TypedDraft = Omit<TypedForm, 'at'>;

/** A new order by its form's own id, or an edit by the order's. */
export type TypedKey = { form: 'new' | 'order'; id: string };

/** What one store holds beside its keys: the write waiting for each key (the latest alone), and in memory alone the new
 * orders just discarded, for "Nhập lại", and those saved, so that their forms are never opened again. */
type Beside = {
  waiting: Map<string, string | null>;
  discarded: Map<string, TypedForm>;
  saved: Set<string>;
};
const besides = new WeakMap<KeyValue, Beside>();
function besideOf(kv: KeyValue) {
  let beside = besides.get(kv);
  if (!beside) {
    beside = { waiting: new Map(), discarded: new Map(), saved: new Set() };
    besides.set(kv, beside);
  }
  return beside;
}

/** A grid as kept: none, or a whole one. */
const isGrid = (one: unknown) =>
  one === undefined ||
  (isObject(one) &&
    typeof one['productId'] === 'string' &&
    isObject(one['texts']) &&
    Object.values(one['texts']).every((text) => typeof text === 'string'));

const isCopy = (one: unknown) => {
  if (!areStrings(one, ['id', 'number'])) return false;
  const { note } = one as Record<string, unknown>;
  return note === undefined || areStrings(note, ['text', 'customerId']);
};

/** Whether a value read back is a typed form of this shape, not older than `TYPED_MS`. */
const isTyped = (one: unknown, now: number): one is TypedForm => {
  if (!isObject(one) || typeof one['at'] !== 'number' || one['at'] <= now - TYPED_MS) return false;
  const { boxes, addRow, urgent, language, copy, orderId, from, grid } = one;
  return (
    isBoxes(boxes) &&
    isGrid(grid) &&
    areStrings(addRow, ['productId', 'productText', 'quantityText']) &&
    typeof urgent === 'boolean' &&
    typeof language === 'string' &&
    (copy === undefined || isCopy(copy)) &&
    (orderId === undefined || typeof orderId === 'string') &&
    (from === undefined || (areStrings(from, ['v']) && isBoxes((from as { boxes: unknown }).boxes)))
  );
};

/** What a key holds, where it still reads. */
async function typedAt(kv: KeyValue, key: string, now: number) {
  const text = await kv.get(key);
  if (text === undefined) return undefined;
  try {
    const found: unknown = JSON.parse(text);
    return isTyped(found, now) ? found : undefined;
  } catch {
    return undefined;
  }
}

/** What one person typed on orders and has not saved, kept on the device. Every read takes the scope, never a bare
 * id. `alive` says whether the session held is still the one the store was made for: nothing is written once it is
 * not, whether nobody or another person is signed in, from this tab or from another. */
export function typedOrders(
  kv: KeyValue,
  scope: HeldScope,
  { now = Date.now, alive = () => true }: { now?: () => number; alive?: () => boolean } = {},
) {
  const prefix = scopeKey(PREFIX, scope);
  const beside = besideOf(kv);
  const visit = visitOf(kv, prefix);
  const photos = orderPhotos(kv, scope, now, alive);
  const keyOf = ({ form, id }: TypedKey) => `${prefix}${form}|${id}`;
  /** Whether this store's person has not signed out since it was made, and their session is still the one held. */
  const open = () => visit.open() && alive();
  /** A change to one key: one that comes while a write is under way waits, the latest alone. */
  const put = (key: string, text: string | null) => {
    beside.waiting.set(key, text);
    return queued(
      kv,
      async () => {
        const next = beside.waiting.get(key);
        if (next === undefined) return;
        beside.waiting.delete(key);
        if (next === null) await kv.del(key);
        else await kv.set(key, next);
      },
      undefined,
    );
  };
  const stamped = (draft: TypedDraft): TypedForm => ({ ...draft, at: now() });
  return {
    read: (key: TypedKey) => queued(kv, () => typedAt(kv, keyOf(key), now()), undefined),
    write: (key: TypedKey, draft: TypedDraft) => {
      if (!open()) return Promise.resolve();
      // the photos the form names live as long as it does
      if (draft.boxes.photos) void photos.renew(draft.boxes.photos);
      return put(keyOf(key), JSON.stringify(stamped(draft)));
    },
    remove: (key: TypedKey) => put(keyOf(key), null),
    /** A new order's form once its order is saved: off the device, and remembered while the app is open. */
    finish: (key: TypedKey) => {
      beside.saved.add(keyOf(key));
      return put(keyOf(key), null);
    },
    wasSaved: (id: string) => beside.saved.has(keyOf({ form: 'new', id })),
    /** Every one of a kind, the last changed first. */
    list: (form: TypedKey['form']) =>
      queued(kv, async () => {
        const start = `${prefix}${form}|`;
        const found: { id: string; typed: TypedForm }[] = [];
        for (const key of await kv.keys()) {
          if (!key.startsWith(start)) continue;
          const typed = await typedAt(kv, key, now());
          if (typed) found.push({ id: key.slice(start.length), typed });
        }
        return found.sort((a, b) => b.typed.at - a.typed.at);
      }, []),
    /** A new order's "Hủy": off the device, and held in memory while the orders' list offers it back. */
    discard: (key: TypedKey, draft: TypedDraft) => {
      if (open()) beside.discarded.set(keyOf(key), stamped(draft));
      return put(keyOf(key), null);
    },
    discarded: (id: string) => beside.discarded.get(keyOf({ form: 'new', id })),
    dismiss: (id: string) => void beside.discarded.delete(keyOf({ form: 'new', id })),
    /** A sign-out: this person's typed orders leave the device, and nothing more of this visit is written. */
    forget: () => {
      visit.leave();
      for (const held of [beside.waiting, beside.discarded]) {
        for (const key of [...held.keys()]) if (key.startsWith(prefix)) held.delete(key);
      }
      return queued(
        kv,
        async () => {
          for (const key of await kv.keys()) if (key.startsWith(prefix)) await kv.del(key);
        },
        undefined,
      );
    },
  };
}
export type TypedOrderStore = ReturnType<typeof typedOrders>;

/** At boot: the typed orders older than `TYPED_MS`, and what no longer reads, leave the device, whoever's. */
export function sweepTyped(kv: KeyValue, now: number) {
  return queued(
    kv,
    async () => {
      for (const key of await kv.keys()) {
        if (key.startsWith(`${PREFIX}|`) && !(await typedAt(kv, key, now))) await kv.del(key);
      }
    },
    undefined,
  );
}
