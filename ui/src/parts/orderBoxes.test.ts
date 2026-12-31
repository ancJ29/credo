import type { OrderDoc } from '@credo/shared';
import { renderHook } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import type { KeyValue } from '../copies';
import { createI18n } from '../i18n';
import { boxesOf, followOrder } from '../orderFollow';
import { type TypedBoxes, type TypedDraft, type TypedKey, typedOrders } from '../typedOrders';
import { linesAndNoteAlone } from './keptEdit';
import { boxesEmpty, sameCustomer, sameWords, typedOf } from './orderBoxes';
import { type FormBoxes, heldBy } from './orderFormState';
import { type TypedHandle, useKeepEdit, useKeepTyped } from './useTypedOrder';

/** The texts below were written by the code of 30 December, before the boxes had a table: what a phone holds today. */
const KEPT = {
  newFull:
    '{"boxes":{"customerId":"c1","walkInOn":true,"buyer":{"name":" Chị Hoa ","phone":"0901234567","address":"12 Lê Lợi ","mapUrl":"https://maps.app.goo.gl/x","pin":{"lat":10.7,"lng":106.7,"address":"12 Lê Lợi"}},"lines":[{"productId":"P1","quantity":2,"cells":[{"of":{"size":"M"},"quantity":2}]},{"productId":"P2","quantity":1.5}],"note":" gọi trước ","noLines":true,"message":" 10 áo ","photos":["ph1","ph2"],"orderedOn":"2026-12-29","deliverOn":"2026-12-31","own":{"po":"PO-1"}},"addRow":{"productId":"P3","productText":"Ba","quantityText":"3"},"urgent":true,"language":"vi","copy":{"id":"O1","number":"DH-1"},"grid":{"productId":"P1","texts":{"M":"2"}},"at":1800000000000}',
  newBare:
    '{"boxes":{"customerId":"","walkInOn":false,"buyer":{"name":"","phone":"","address":"","mapUrl":""},"lines":[],"note":"","orderedOn":null,"deliverOn":"","own":{}},"addRow":{"productId":"","productText":"","quantityText":""},"urgent":false,"language":"vi","at":1800000000000}',
  editFull:
    '{"boxes":{"customerId":"c1","walkInOn":true,"buyer":{"name":" Chị Hoa ","phone":"0901234567","address":"12 Lê Lợi ","mapUrl":"https://maps.app.goo.gl/x","pin":{"lat":10.7,"lng":106.7,"address":"12 Lê Lợi"}},"lines":[{"productId":"P1","quantity":2,"cells":[{"of":{"size":"M"},"quantity":2}]},{"productId":"P2","quantity":1.5}],"note":" gọi trước ","noLines":true,"message":" 10 áo ","photos":["ph1","ph2"],"orderedOn":"2026-12-29","deliverOn":"2026-12-31","own":{"po":"PO-1"}},"addRow":{"productId":"P3","productText":"Ba","quantityText":"3"},"urgent":false,"grid":{"productId":"P1","texts":{"M":"2"}},"language":"vi","from":{"v":"7","boxes":{"customerId":"c1","walkInOn":false,"buyer":{"name":"","phone":"","address":"","mapUrl":""},"lines":[{"productId":"P1","quantity":2}],"note":"cũ","message":"lời","photos":["ph0"],"orderedOn":"2026-12-28","deliverOn":"2026-12-31","own":{}}},"at":1800000000000}',
  editBare:
    '{"boxes":{"customerId":"","walkInOn":false,"buyer":{"name":"","phone":"","address":"","mapUrl":""},"lines":[],"note":"","orderedOn":"2026-12-30","deliverOn":"","own":{}},"addRow":{"productId":"","productText":"","quantityText":""},"urgent":false,"language":"vi","from":{"v":"7","boxes":{"customerId":"c1","walkInOn":false,"buyer":{"name":"","phone":"","address":"","mapUrl":""},"lines":[{"productId":"P1","quantity":2}],"note":"cũ","message":"lời","photos":["ph0"],"orderedOn":"2026-12-28","deliverOn":"2026-12-31","own":{}}},"at":1800000000000}',
  correctionFull:
    '{"boxes":{"customerId":"c1","walkInOn":true,"buyer":{"name":" Chị Hoa ","phone":"0901234567","address":"12 Lê Lợi ","mapUrl":"https://maps.app.goo.gl/x","pin":{"lat":10.7,"lng":106.7,"address":"12 Lê Lợi"}},"lines":[{"productId":"P1","quantity":2,"cells":[{"of":{"size":"M"},"quantity":2}]},{"productId":"P2","quantity":1.5},{"productId":"P4","quantity":0}],"note":" gọi trước ","message":" 10 áo ","photos":["ph1","ph2"],"orderedOn":"2026-12-29","deliverOn":"2026-12-31","own":{}},"addRow":{"productId":"","productText":"","quantityText":""},"urgent":false,"language":"vi","from":{"v":"7","boxes":{"customerId":"c1","walkInOn":false,"buyer":{"name":"","phone":"","address":"","mapUrl":""},"lines":[{"productId":"P1","quantity":2}],"note":"cũ","message":"lời","photos":["ph0"],"orderedOn":"2026-12-28","deliverOn":"2026-12-31","own":{}}},"at":1800000000000}',
  correctionBare:
    '{"boxes":{"customerId":"","walkInOn":false,"buyer":{"name":"","phone":"","address":"","mapUrl":""},"lines":[{"productId":"P1","quantity":0}],"note":"","orderedOn":"2026-12-28","deliverOn":"","own":{}},"addRow":{"productId":"","productText":"","quantityText":""},"urgent":false,"language":"vi","from":{"v":"7","boxes":{"customerId":"c1","walkInOn":false,"buyer":{"name":"","phone":"","address":"","mapUrl":""},"lines":[{"productId":"P1","quantity":2}],"note":"cũ","message":"lời","photos":["ph0"],"orderedOn":"2026-12-28","deliverOn":"2026-12-31","own":{}}},"at":1800000000000}',
};

const NOW = 1_800_000_000_000;
const SCOPE = { company: 'demo', person: 'lan' };
const KEY: TypedKey = { form: 'new', id: 'f1' };

function memory(): KeyValue & { held: Map<string, string> } {
  const held = new Map<string, string>();
  return {
    held,
    get: (key) => Promise.resolve(held.get(key)),
    set: (key, value) => Promise.resolve(held.set(key, value)),
    del: (key) => Promise.resolve(held.delete(key)),
    keys: () => Promise.resolve([...held.keys()]),
  };
}

const EMPTY_ROW = { productId: '', productText: '', quantityText: '' };

const wrapper = ({ children }: { children: ReactNode }) =>
  createElement(I18nextProvider, { i18n: createI18n('vi') }, children);

/** The text the device holds of one draft. */
async function written(draft: TypedDraft) {
  const kv = memory();
  await typedOrders(kv, SCOPE, { now: () => NOW }).write(KEY, draft);
  return [...kv.held.values()][0];
}

async function read(text: string) {
  const kv = memory();
  await typedOrders(kv, SCOPE, { now: () => NOW }).write(KEY, {
    boxes: {},
  } as unknown as TypedDraft);
  kv.held.set([...kv.held.keys()][0], text);
  return (await typedOrders(kv, SCOPE, { now: () => NOW }).read(KEY))!;
}

/** The saved order the kept edits below were typed over. */
const SAVED = {
  v: '7',
  record: {
    day: '2026-12-28',
    customer: { id: 'c1', name: 'Hoa', extra: {} },
    lines: [{ productId: 'P1', quantity: 2 }],
    note: 'cũ',
    message: { text: 'lời', photos: ['ph0'] },
    deliverOn: '2026-12-31',
    extra: {},
  },
} as unknown as OrderDoc;

/** The draft the new order's form hands over, holding what a kept one holds. */
function keptAsNew({ boxes, addRow, urgent, copy, grid }: Omit<TypedDraft, 'language'>) {
  const { orderedOn, own, ...held } = boxes;
  let draft: TypedDraft | undefined;
  const keep = (given: TypedDraft) => (draft = given);
  renderHook(
    () =>
      useKeepTyped(
        { keep } as unknown as TypedHandle,
        { ...held, orderedOn: orderedOn ?? '2026-12-30', extra: { po: 'as stored' } },
        addRow,
        { orderedPick: orderedOn, filledDay: '', own, urgent, copy, grid },
      ),
    { wrapper },
  );
  return draft!;
}

/** The draft an open edit hands over, holding what a kept one holds. */
function keptAsEdit({ boxes, addRow, grid }: Omit<TypedDraft, 'language'>) {
  const { orderedOn, own, ...held } = boxes;
  let draft: TypedDraft | undefined;
  const props = {
    keep: (given: TypedDraft) => (draft = given),
    drawn: SAVED,
    boxes: { ...held, orderedOn: orderedOn!, extra: {} },
    own,
    addRow,
    grid,
    fields: [],
  };
  const hook = renderHook((given) => useKeepEdit(given), {
    initialProps: { ...props, differs: false },
    wrapper,
  });
  hook.rerender({ ...props, differs: true });
  return draft!;
}

describe('a form the device holds today', () => {
  it.each(Object.entries(KEPT))(
    '%s opens to the same boxes and is written the same',
    async (name, text) => {
      const found = await read(text);
      expect(found.boxes).toEqual((JSON.parse(text) as { boxes: TypedBoxes }).boxes);
      const draft = name.startsWith('new') ? keptAsNew(found) : keptAsEdit(found);
      const { at: _at, ...was } = found;
      // the form's id of a press, the copy and the version stay where the hook puts them
      expect(await written({ ...draft, ...(was.from ? { from: draft.from! } : {}) })).toBe(text);
    },
  );
});

/** A buyer's order, and a customer's. */
const WALK_IN = { walkIn: true, name: 'Hoa', extra: { phone: '0901234567' } };
const orderOf = (customer: object) =>
  ({
    v: '1',
    record: {
      day: '2026-12-20',
      customer,
      lines: [{ productId: 'P1', quantity: 2 }],
      deliverOn: '2026-12-22',
      extra: { po: 'a' },
    },
  }) as unknown as OrderDoc;

type Changed<Key extends keyof TypedBoxes> = {
  /** The box with something typed in it. */
  typed: TypedBoxes[Key];
  /** The same as the form holds it, where it is not kept under the same key. */
  form?: Partial<FormBoxes>;
  /** The buyer's boxes count only with the switch on. */
  walkIn?: true;
  /** A value the device can hold that is none of this box's. */
  bad: unknown;
  /** Whether a confirmed order's correction takes the change. */
  corrected: boolean;
};

/** A box added to the form and not named here does not compile. */
const CHANGED: { [Key in keyof Required<TypedBoxes>]: Changed<Key> } = {
  customerId: { typed: 'c9', bad: 1, corrected: false },
  walkInOn: { typed: true, bad: 'yes', corrected: false },
  buyer: {
    typed: { name: 'Lan', phone: '', address: '', mapUrl: '' },
    walkIn: true,
    bad: { name: 'Lan' },
    corrected: false,
  },
  lines: { typed: [{ productId: 'P2', quantity: 3 }], bad: [{ productId: 'P2' }], corrected: true },
  note: { typed: 'n', bad: 1, corrected: true },
  noLines: { typed: true, bad: 'yes', corrected: true },
  message: { typed: 'm', bad: 1, corrected: true },
  photos: { typed: ['ph'], bad: [1], corrected: true },
  orderedOn: { typed: '2026-12-19', bad: 1, corrected: false },
  deliverOn: { typed: '2026-12-25', bad: null, corrected: false },
  own: { typed: { po: 'b' }, form: { extra: { po: 'b' } }, bad: { po: 1 }, corrected: false },
};

const BLANK: TypedBoxes = {
  customerId: '',
  walkInOn: false,
  buyer: { name: '', phone: '', address: '', mapUrl: '' },
  lines: [],
  note: '',
  orderedOn: null,
  deliverOn: '',
  own: {},
};

describe.each(Object.keys(CHANGED) as (keyof TypedBoxes)[])('the box %s', (key) => {
  const { typed, form, walkIn, bad, corrected } = CHANGED[key];
  const patch: Partial<FormBoxes> = form ?? { [key]: typed };
  const order = orderOf(walkIn ? WALK_IN : { id: 'c1', name: 'Hoa', extra: {} });
  const was = boxesOf(order);
  const changed: FormBoxes = { ...was, ...patch };
  const kept: TypedBoxes = { ...BLANK, [key]: typed };

  it('is typed work, and not what the order holds', () => {
    expect(boxesEmpty(BLANK, '')).toBe(true);
    expect(boxesEmpty(kept, '')).toBe(false);
    expect(heldBy(was, '2026-12-20').all(order)).toBe(true);
    expect(heldBy(changed, '2026-12-20').all(order)).toBe(false);
  });

  it('is taken from a newer version', () => {
    expect(followOrder(was, changed, was).boxes[key === 'own' ? 'extra' : key]).toEqual(
      changed[key === 'own' ? 'extra' : key],
    );
  });

  it('is kept and read back, and a value that is none of it is not', async () => {
    const draft = { boxes: kept, addRow: EMPTY_ROW, urgent: false, language: 'vi' };
    expect((await read(await written(draft))).boxes).toEqual(kept);
    const wrong = { ...draft, boxes: { ...kept, [key]: bad } as TypedBoxes };
    expect(await read(await written(wrong))).toBeUndefined();
  });

  it('holds a kept edit back from a confirmed order, or not, as a correction takes it', () => {
    const draft = { boxes: kept, addRow: EMPTY_ROW, urgent: false, language: 'vi', at: 0 };
    expect(linesAndNoteAlone({ ...draft, from: { v: '1', boxes: BLANK } })).toBe(corrected);
  });
});

describe('the boxes that are not as their neighbours', () => {
  it('takes the planned day the app filled for nothing typed', () => {
    expect(boxesEmpty({ ...BLANK, deliverOn: '2026-12-31' }, '2026-12-31')).toBe(true);
  });

  it('takes another place chosen for the same words as another customer typed', () => {
    const at = (lat: number) => ({
      walkInOn: true,
      customerId: '',
      buyer: { ...BLANK.buyer, address: 'Chợ cũ', pin: { lat, lng: 106.7, address: 'x' } },
    });
    expect(sameCustomer(at(10.7), at(10.7))).toBe(true);
    expect(sameCustomer(at(10.7), at(10.8))).toBe(false);
  });

  it('takes a pin alone for nothing typed', () => {
    const pin = { lat: 10.7, lng: 106.7, address: '' };
    expect(boxesEmpty({ ...BLANK, buyer: { ...BLANK.buyer, pin } }, '')).toBe(true);
  });

  it('keeps a confirmed order’s edit where an own field typed on before is no longer typed', () => {
    const from = { ...BLANK, own: { po: 'a' } };
    const edit = { addRow: EMPTY_ROW, urgent: false, language: 'vi', at: 0 };
    expect(linesAndNoteAlone({ ...edit, boxes: BLANK, from: { v: '1', boxes: from } })).toBe(true);
  });

  it('compares what was typed for a correction as it stands, untrimmed', () => {
    const edit = { addRow: EMPTY_ROW, urgent: false, language: 'vi', at: 0 };
    const spaced = { ...BLANK, buyer: { ...BLANK.buyer, name: ' ' } };
    expect(linesAndNoteAlone({ ...edit, boxes: spaced, from: { v: '1', boxes: BLANK } })).toBe(
      false,
    );
  });

  it('leaves an empty switch and message out of what is kept, and keeps an emptied list of photos', () => {
    const { own, orderedOn, ...boxes } = BLANK;
    const off = { ...boxes, noLines: false, message: '', photos: [] };
    expect(Object.keys(typedOf(off, orderedOn, own))).toEqual([
      'customerId',
      'walkInOn',
      'buyer',
      'lines',
      'note',
      'photos',
      'orderedOn',
      'deliverOn',
      'own',
    ]);
  });

  it('trims what was typed, and an order’s own words only where another form holds them', () => {
    const typed = {
      walkInOn: true,
      customerId: '',
      buyer: { ...BLANK.buyer, name: ' Hoa ' },
    };
    const spaced = { ...typed, buyer: { ...typed.buyer, name: 'Hoa ' } };
    expect(sameCustomer(typed, spaced)).toBe(true);
    expect(sameCustomer(typed, spaced, 'held')).toBe(false);
    expect(sameWords(' a ', 'a')).toBe(true);
    expect(sameWords('a', 'a ')).toBe(false);
  });
});
