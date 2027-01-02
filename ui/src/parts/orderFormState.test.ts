import type { CustomField, OrderCustomer, OrderDoc, Product } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import {
  buyerOf,
  copyStart,
  dayRange,
  heldBy,
  joined,
  keptLines,
  linesOf,
  pricedLines,
  saveOf,
  stepOf,
  hasNoProducts,
  otherBuyer,
  type FormBoxes,
} from './orderFormState';

const doc = (record: Record<string, unknown>, v = 3) => ({ v, record }) as unknown as OrderDoc;
const product = (id: string, price?: number) =>
  ({
    id,
    code: `C${id}`,
    name: `P${id}`,
    unit: 'kg',
    ...(price === undefined ? {} : { price }),
  }) as Product;

const boxes: FormBoxes = {
  customerId: 'c1',
  walkInOn: false,
  buyer: { name: '', phone: '', address: '', mapUrl: '' },
  lines: [{ productId: 'a', quantity: 2 }],
  note: '',
  orderedOn: '2026-12-20',
  deliverOn: '',
};

describe('the order form state', () => {
  it('joins a product added twice into one line, capped', () => {
    expect(joined([{ productId: 'a', quantity: 1 }], 'a', 2)).toEqual([
      { productId: 'a', quantity: 3 },
    ]);
    expect(joined([], 'a', 2)).toEqual([{ productId: 'a', quantity: 2 }]);
  });

  it('copies the buyer, the lines without their prices and the note, never days, urgency, own values or photos', () => {
    const record = {
      id: 'o1',
      number: 'DH-1',
      customer: { kind: 'customer', id: 'c1', name: 'X' },
      lines: [
        { productId: 'a', quantity: 2, price: 5, amount: 10 },
        { productId: 'b', quantity: 1, picks: { cells: [{ values: ['M'], quantity: 1 }] } },
      ],
      note: 'gói riêng',
      message: { text: 'chiều nay', photos: ['ph'] },
      extra: { k: 1 },
      urgent: true,
      orderedOn: '2026-12-19',
      deliverOn: '2026-12-22',
    };
    expect(copyStart(doc(record))).toEqual({
      customerId: 'c1',
      lines: [
        { productId: 'a', quantity: 2 },
        { productId: 'b', quantity: 1, cells: [{ values: ['M'], quantity: 1 }] },
      ],
      note: { text: 'gói riêng', customerId: 'c1' },
      photosLeft: true,
      from: { id: 'o1', number: 'DH-1' },
    });
    const walkIn = { walkIn: true, name: 'Lan', extra: { phone: '0900000000' } };
    const spoken = copyStart(
      doc({ ...record, customer: walkIn, lines: [], note: '', message: { text: '5 áo' } }),
    );
    expect(spoken).toMatchObject({ customerId: '', lines: [], message: '5 áo' });
    expect(spoken.walkIn?.name).toBe('Lan');
    expect(spoken).not.toHaveProperty('note');
    expect(spoken).not.toHaveProperty('photosLeft');
    expect(copyStart(doc({ ...record, customer: walkIn })).note).toEqual({
      text: 'gói riêng',
      customerId: '',
      name: 'Lan',
      phone: '0900000000',
    });
  });

  it('tells another buyer than a copied note’s from nobody chosen and from the same one', () => {
    const none = { name: '', phone: '', address: '', mapUrl: '' };
    const listed = { text: 't', customerId: 'c1' };
    const at = (walkInOn: boolean, customerId: string, name = '', phone = '') => ({
      walkInOn,
      customerId,
      buyer: { ...none, name, phone },
    });
    expect(otherBuyer(listed, at(false, 'c1'))).toBe(false);
    expect(otherBuyer(listed, at(false, ''))).toBe(false);
    expect(otherBuyer(listed, at(false, 'c2'))).toBe(true);
    expect(otherBuyer(listed, at(true, 'c1'))).toBe(false);
    expect(otherBuyer(listed, at(true, 'c1', 'Mai'))).toBe(true);
    const walkIn = { text: 't', customerId: '', name: 'Lan', phone: '0900000000' };
    expect(otherBuyer(walkIn, at(true, '', ' Lan '))).toBe(false);
    expect(otherBuyer(walkIn, at(true, '', 'Lân', '0900000000'))).toBe(false);
    expect(otherBuyer(walkIn, at(true, '', 'Mai'))).toBe(true);
    expect(otherBuyer({ ...walkIn, phone: '' }, at(true, '', 'Mai'))).toBe(true);
    expect(otherBuyer(walkIn, at(false, 'c2'))).toBe(true);
  });

  it('draws lines at the saved price, else the list price, else none', () => {
    const saved = doc({ lines: [{ productId: 'a', quantity: 1, price: 5 }] });
    const lines = [
      { productId: 'a', quantity: 2 },
      { productId: 'b', quantity: 1 },
      { productId: 'c', quantity: 1 },
      { productId: 'gone', quantity: 1 },
    ];
    const drawn = pricedLines(lines, [product('a', 9), product('b', 4), product('c')], saved);
    expect(drawn.map((line) => line.price)).toEqual([5, 4, undefined]);
    expect(drawn[0]?.amount).toBe(10);
    expect(drawn[2]).not.toHaveProperty('amount');
    expect(pricedLines([{ productId: 'b', quantity: 1 }], [product('b', 4)], null)[0]?.price).toBe(
      4,
    );
  });

  it('holds a walk-in buyer’s pin beside the address it was set on', () => {
    const customer = {
      walkIn: true,
      name: 'An',
      extra: { address: '9 Lê Lợi', lat: 10.5, lng: 106.5 },
    } as unknown as OrderCustomer;
    expect(buyerOf(customer).pin).toEqual({ lat: 10.5, lng: 106.5, address: '9 Lê Lợi' });
  });

  it('sends the buyer’s point over another address only where the company pins', () => {
    const pin = { lat: 10.5, lng: 106.5, address: '9 Lê Lợi' };
    const typed = {
      ...boxes,
      walkInOn: true,
      buyer: { name: 'An', phone: '', address: 'Chợ cũ', mapUrl: '', pin },
    };
    const context = { doc: null, madeDay: '2026-12-20', copyFrom: undefined, urgent: false };
    const sent = (pins: boolean) =>
      saveOf(typed, typed.lines, { ...context, repriced: false, pins }).request;
    expect(sent(true)).toMatchObject({
      walkIn: { address: 'Chợ cũ', lat: 10.5, lng: 106.5 },
    });
    expect(sent(false)).toEqual(
      expect.objectContaining({ walkIn: { name: 'An', address: 'Chợ cũ' } }),
    );
  });

  it('counts the delivery’s first day from the day made where the order’s day is emptied', () => {
    const made = '2026-12-20';
    expect(dayRange('orders.deliverDateRange', made, '', 'vi')).toEqual(
      dayRange('orders.deliverDateRange', made, made, 'vi'),
    );
  });

  it('says an order has no products only with a word or a photo and no product, or as it was saved', () => {
    const lined = doc({ lines: [{ productId: 'a', quantity: 1 }] });
    const nothing = doc({ lines: [] });
    const spoken = doc({ lines: [], message: { text: 'áo' } });
    expect(hasNoProducts(null, [], '', '', [])).toBe(false);
    expect(hasNoProducts(null, [], '', '  ', [])).toBe(false);
    expect(hasNoProducts(null, [], '', 'áo', [])).toBe(true);
    expect(hasNoProducts(null, [], '', '', ['p'])).toBe(true);
    expect(hasNoProducts(null, [], 'a', 'áo', [])).toBe(false);
    expect(hasNoProducts(null, [{ productId: 'a', quantity: 1 }], '', 'áo', [])).toBe(false);
    expect(hasNoProducts(lined, [], '', '', [])).toBe(false);
    expect(hasNoProducts(spoken, [], '', '', [])).toBe(false);
    // saved with nothing before: it still saves as it did
    expect(hasNoProducts(nothing, [], '', '', [])).toBe(true);
  });

  it('reads which step shows', () => {
    const all = [true, true, true, true];
    expect(stepOf(NaN, all)).toBe(1);
    expect(stepOf(2.5, all)).toBe(1);
    expect(stepOf(0, all)).toBe(1);
    // a number past the last is the last: an old address's third or fourth stage of two
    expect(stepOf(5, all)).toBe(4);
    expect(stepOf(3, [true, true])).toBe(2);
    expect(stepOf(4, [false, true])).toBe(1);
    expect(stepOf(3, all)).toBe(3);
    expect(stepOf(3, [true, false, true, true])).toBe(2);
    expect(stepOf(4, all)).toBe(4);
  });

  it('holds a walk-in buyer, trimmed, against the order', () => {
    const buyer = { name: ' Lan ', phone: '', address: '', mapUrl: '' };
    const walkIn = doc({
      customer: { walkIn: true, name: 'Lan', extra: {} },
      lines: [],
    });
    const held = heldBy({ ...boxes, walkInOn: true, buyer, lines: [] }, '2026-12-20');
    expect(held.customer(walkIn)).toBe(true);
    expect(
      heldBy(
        { ...boxes, walkInOn: true, buyer: { ...buyer, name: 'Mai' }, lines: [] },
        '2026-12-20',
      ).customer(walkIn),
    ).toBe(false);
    expect(held.customer(null)).toBe(false);
  });

  it('names what a walk-in save sends and what it changed', () => {
    const buyer = { name: 'Lan', phone: '0900000000', address: ' 1 St ', mapUrl: ' http://m ' };
    const { request, changed } = saveOf(
      {
        ...boxes,
        walkInOn: true,
        buyer,
        note: ' hi ',
        deliverOn: '2026-12-21',
        orderedOn: '2026-12-19',
      },
      boxes.lines,
      { doc: null, madeDay: '2026-12-20', copyFrom: 'o1', urgent: true, repriced: false },
    );
    expect(request).toMatchObject({
      walkIn: { name: 'Lan', phone: '0900000000', address: '1 St', mapUrl: 'http://m' },
      copiedFrom: 'o1',
      urgent: true,
      note: 'hi',
      orderedOn: '2026-12-19',
      deliverOn: '2026-12-21',
    });
    expect(changed).toEqual(['details', 'lines']);
    const bare = saveOf(
      { ...boxes, walkInOn: true, buyer: { name: 'Lan', phone: '', address: '', mapUrl: 'x' } },
      [],
      { doc: null, madeDay: '2026-12-20', copyFrom: undefined, urgent: false, repriced: false },
    );
    expect(bare.request.walkIn).toEqual({ name: 'Lan' });
  });

  it('sends a draft over its version and changes nothing when nothing moved', () => {
    const draft = doc({
      customer: { kind: 'customer', id: 'c1', name: 'X' },
      lines: [{ productId: 'a', quantity: 2 }],
      extra: { k: 1 },
      orderedOn: '2026-12-20',
      deliverOn: '2026-12-22',
      day: '2026-12-20',
    });
    const same = saveOf({ ...boxes, deliverOn: '2026-12-22' }, boxes.lines, {
      doc: draft,
      madeDay: '2026-12-20',
      copyFrom: undefined,
      urgent: false,
      repriced: false,
    });
    expect(same.request).toMatchObject({
      customerId: 'c1',
      version: 3,
      extra: { k: 1 },
      orderedOn: '2026-12-20',
      deliverOn: '2026-12-22',
    });
    expect(same.request).not.toHaveProperty('note');
    expect(same.changed).toEqual([]);
    const cleared = saveOf({ ...boxes, deliverOn: '' }, boxes.lines, {
      doc: draft,
      madeDay: '2026-12-20',
      copyFrom: undefined,
      urgent: false,
      repriced: true,
    });
    expect(cleared.request).toMatchObject({ deliverOn: '' });
    expect(cleared.changed).toEqual(['details', 'lines']);
  });
});

describe('a picked line in the form', () => {
  const SIZE: CustomField = {
    key: 'f1',
    label: { vi: 'Size', en: 'Size' },
    kind: 'words',
    options: [],
    inList: false,
    pickedOnOrder: true,
  };
  const cells = [{ of: { f1: 'M' }, quantity: 3 }];
  const picks = { fields: [{ key: 'f1', label: { vi: 'Cỡ', en: 'Size' } }], cells };
  const picked = { productId: 'a', quantity: 3, cells };
  const saved = doc({ day: '2026-12-20', lines: [{ productId: 'a', quantity: 3, picks }] });

  it('is replaced by the grid’s figures, and never added to by the quantity box', () => {
    const grown = [{ of: { f1: 'L' }, quantity: 5 }];
    expect(joined([picked], 'a', 5, grown)).toEqual([
      { productId: 'a', quantity: 5, cells: grown },
    ]);
    expect(joined([{ productId: 'a', quantity: 9 }], 'a', 3, cells)).toEqual([picked]);
    expect(joined([], 'a', 3, cells)).toEqual([picked]);
    expect(joined([picked], 'a', 2)).toEqual([picked]);
  });

  it('comes from a saved line with its cells', () => {
    expect(linesOf(saved)).toEqual([picked]);
  });

  it('keeps its cells from the device only where the save would take them', () => {
    const plain = { productId: 'a', quantity: 3 };
    expect(keptLines([picked], [SIZE], null)).toEqual([picked]);
    expect(keptLines([picked], [], saved)).toEqual([picked]);
    expect(keptLines([picked, plain], [], null)).toEqual([plain, plain]);
  });

  it('is drawn with its picks, in the saved line’s words over today’s', () => {
    expect(pricedLines([picked], [product('a')], null, [SIZE])[0]?.picks?.fields[0]?.label.vi).toBe(
      'Size',
    );
    expect(pricedLines([picked], [product('a')], saved, [SIZE])[0]?.picks).toEqual(picks);
    expect(pricedLines([picked], [product('a')], null)[0]).not.toHaveProperty('picks');
  });

  it('is sent with its cells, and is a change only where they differ', () => {
    const context = {
      doc: saved,
      madeDay: '2026-12-20',
      copyFrom: undefined,
      urgent: false,
      repriced: false,
    };
    const held = { ...boxes, lines: [{ cells, quantity: 3, productId: 'a' }] };
    expect(heldBy(held, '2026-12-20').lines(saved)).toBe(true);
    expect(saveOf(held, held.lines, context).changed).not.toContain('lines');
    const moved = [{ productId: 'a', quantity: 3, cells: [{ of: { f1: 'L' }, quantity: 3 }] }];
    const sent = saveOf({ ...boxes, lines: moved }, moved, context);
    expect(sent.request.lines).toEqual(moved);
    expect(sent.changed).toContain('lines');
  });
});

describe('an order with no products in the form', () => {
  const context = {
    doc: null,
    madeDay: '2026-12-20',
    copyFrom: undefined,
    urgent: false,
    repriced: false,
  };
  const none = doc({
    customer: { id: 'C1', extra: {} },
    day: '2026-12-20',
    lines: [],
    message: { text: 'áo' },
    extra: {},
  });

  it('is sent with `noLines` and the words trimmed, and emptied words are taken off', () => {
    const typed = { ...boxes, noLines: true, message: ' áo ' };
    expect(saveOf(typed, [], context).request).toMatchObject({
      lines: [],
      noLines: true,
      message: { text: 'áo' },
    });
    const emptied = saveOf({ ...typed, message: ' ' }, [], { ...context, doc: none });
    expect(emptied.request.message).toBeNull();
    expect(emptied.changed).toContain('lines');
    expect(saveOf(typed, [], { ...context, doc: none }).request).not.toHaveProperty('message');
  });

  it('holds the order’s lines only where the order has none', () => {
    expect(heldBy({ ...boxes, noLines: true }, '2026-12-20').lines(none)).toBe(true);
    expect(heldBy({ ...boxes, noLines: true }, '2026-12-20').lines(null)).toBe(false);
  });
});

describe('a walk-in with a phone and no name', () => {
  const PHONE = '0903111001';
  const WRITTEN = 'Khách lẻ · 0903-111-001';
  const buyer = { name: '', phone: PHONE, address: '', mapUrl: '' };
  const saved = (name: string) =>
    doc({
      day: '2026-12-20',
      customer: { walkIn: true, unnamed: true, name, extra: { phone: PHONE } },
      lines: [],
    });
  const sent = (over: Partial<typeof buyer>, was: OrderDoc | null = null, word?: string) =>
    saveOf(
      {
        customerId: '',
        walkInOn: true,
        buyer: { ...buyer, ...over },
        lines: [],
        note: '',
        orderedOn: '2026-12-20',
        deliverOn: '',
      },
      [],
      {
        doc: was,
        madeDay: '2026-12-20',
        copyFrom: undefined,
        urgent: false,
        repriced: false,
        ...(word === undefined ? {} : { walkInWord: word }),
      },
    ).request.walkIn;

  it('is read back as an empty name box', () => {
    expect(buyerOf(saved(WRITTEN).record.customer)).toMatchObject({ name: '', phone: PHONE });
  });

  it('is sent by a name written from the phone, marked, only where the word for it is given', () => {
    expect(sent({}, null, 'Khách lẻ')).toEqual({ name: WRITTEN, unnamed: true, phone: PHONE });
    expect(sent({})).toEqual({ name: '', phone: PHONE });
    expect(sent({ name: 'An' }, null, 'Khách lẻ')).toEqual({ name: 'An', phone: PHONE });
  });

  it('keeps the saved name while the phone stands, and writes it anew for another', () => {
    const was = saved(WRITTEN);
    expect(sent({}, was, 'Walk-in')?.name).toBe(WRITTEN);
    expect(sent({ phone: '0903111002' }, was, 'Walk-in')?.name).toBe('Walk-in · 0903-111-002');
  });

  it('is told apart by the phone, so a copied note goes to no other person', () => {
    const at = (name: string, phone: string) => ({
      walkInOn: true,
      customerId: '',
      buyer: { ...buyer, name, phone },
    });
    const note = { text: 't', customerId: '', name: '', phone: PHONE };
    expect(otherBuyer(note, at('', PHONE))).toBe(false);
    expect(otherBuyer(note, at('', ''))).toBe(false);
    expect(otherBuyer(note, at('', '0903111002'))).toBe(true);
    expect(otherBuyer(note, at('Mai', PHONE))).toBe(false);
    // an original with a name: its phone tells only where no name is asked
    const named = { ...note, name: 'Lan' };
    expect(otherBuyer(named, at('', '0903111002'))).toBe(false);
    expect(otherBuyer(named, at('', '0903111002'), true)).toBe(true);
  });
});
