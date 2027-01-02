import { describe, expect, it } from 'vitest';
import type { OrderDoc } from '@credo/shared';
import { againOver, boxesOf, boxesOfRequest, followOrder, gather } from './orderFollow';
import type { Buyer, FormBoxes } from './parts/orderFormState';

const NOBODY: Buyer = { name: '', phone: '', address: '', mapUrl: '' };
const WAS: FormBoxes = {
  customerId: 'c1',
  walkInOn: false,
  buyer: NOBODY,
  lines: [{ productId: 'p1', quantity: 5 }],
  note: 'a',
  orderedOn: '2026-12-01',
  deliverOn: '',
  extra: { colour: 'red' },
};
const walkIn = (name: string): Partial<FormBoxes> => ({
  walkInOn: true,
  customerId: '',
  buyer: { ...NOBODY, name },
});
const line = (productId: string, quantity: number) => ({ productId, quantity });
const boxes = (over: Partial<FormBoxes>): FormBoxes => ({ ...WAS, ...over });

const PARTS: [string, Partial<FormBoxes>, Partial<FormBoxes>][] = [
  ['customer', { customerId: 'c2' }, { customerId: 'c3' }],
  ['customer', walkIn('An'), walkIn('Binh')],
  ['line', { lines: [line('p1', 8)] }, { lines: [line('p1', 7)] }],
  ['note', { note: 'b' }, { note: 'c' }],
  ['orderedOn', { orderedOn: '2026-12-02' }, { orderedOn: '2026-12-03' }],
  ['deliverOn', { deliverOn: '2026-12-02' }, { deliverOn: '2026-12-03' }],
  ['own', { extra: { colour: 'blue' } }, { extra: { colour: 'green' } }],
];

describe('followOrder', () => {
  it.each(PARTS)('%s: only theirs is taken and said', (part, theirs) => {
    const step = followOrder(WAS, boxes(theirs), WAS);
    expect(step.boxes).toEqual(boxes(theirs));
    expect(step.changes).toMatchObject([{ part, typed: false, same: false }]);
  });

  it.each(PARTS)('%s: only the person’s stays, nothing said', (_part, _theirs, mine) => {
    expect(followOrder(WAS, WAS, boxes(mine))).toEqual({ boxes: boxes(mine), changes: [] });
  });

  it.each(PARTS)('%s: both, the person’s stays and theirs is said', (part, theirs, mine) => {
    const step = followOrder(WAS, boxes(theirs), boxes(mine));
    expect(step.boxes).toEqual(boxes(mine));
    expect(step.changes).toMatchObject([{ part, typed: true, same: false }]);
  });

  it.each(PARTS)('%s: theirs equal to what was typed is not said', (part, theirs) => {
    const step = followOrder(WAS, boxes(theirs), boxes(theirs));
    expect(step.changes).toMatchObject([{ part, same: true }]);
    expect(gather([], step.changes)).toEqual([]);
  });

  const TWO = boxes({ lines: [line('p1', 5), line('p2', 1)] });

  it('takes a line they added or removed beside the person’s own', () => {
    const mine = { ...TWO, lines: [line('p1', 5), line('p2', 2), line('p4', 4)] };
    const now = { ...TWO, lines: [line('p2', 1), line('p3', 3)] };
    expect(followOrder(TWO, now, mine).boxes.lines).toEqual([
      line('p2', 2),
      line('p4', 4),
      line('p3', 3),
    ]);
  });

  it('keeps a line the person removed or changed over their change of it', () => {
    const removed = { ...TWO, lines: [line('p2', 1)] };
    const theirs = { ...TWO, lines: [line('p1', 9), line('p2', 1)] };
    expect(followOrder(TWO, theirs, removed).boxes.lines).toEqual([line('p2', 1)]);
    const changed = { ...TWO, lines: [line('p1', 7), line('p2', 1)] };
    expect(followOrder(TWO, removed, changed).boxes.lines).toEqual(changed.lines);
    expect(followOrder(TWO, removed, changed).changes).toMatchObject([
      { id: 'p1', was: 5, now: undefined, mine: 7, typed: true },
    ]);
  });

  it('takes their quantity of a line beside one the person changed', () => {
    const mine = { ...TWO, lines: [line('p1', 5), line('p2', 2)] };
    const now = { ...TWO, lines: [line('p1', 6), line('p2', 1)] };
    expect(followOrder(TWO, now, mine).boxes.lines).toEqual([line('p1', 6), line('p2', 2)]);
  });

  it('leaves the own values alone where the form holds none', () => {
    const none = boxes({ extra: undefined });
    expect(followOrder(none, none, none).boxes).not.toHaveProperty('extra');
  });

  it('takes their lines in their order where none was typed', () => {
    const now = { ...TWO, lines: [line('p2', 1), line('p1', 6)] };
    expect(followOrder(TWO, now, TWO).boxes.lines).toEqual(now.lines);
  });

  it('keeps a text still being typed where they changed nothing', () => {
    expect(followOrder(WAS, WAS, boxes({ note: 'a ' })).boxes.note).toBe('a ');
  });

  it('takes away an own value they removed', () => {
    expect(followOrder(WAS, boxes({ extra: {} }), WAS).boxes.extra).toEqual({});
  });
});

describe('gather', () => {
  const said = (from: number, to: number) =>
    followOrder(
      boxes({ lines: [line('p1', from)] }),
      boxes({ lines: [line('p1', to)] }),
      boxes({ lines: [line('p1', 7)] }),
    ).changes;

  it('says a part once, from the value first seen, and not one that came back', () => {
    expect(gather(said(5, 8), said(8, 9))).toMatchObject([{ was: 5, now: 9 }]);
    expect(gather(said(5, 8), said(8, 5))).toEqual([]);
    expect(gather(said(5, 8), said(8, 7))).toEqual([]);
  });
});

const doc = (v: string, record: object) =>
  ({
    v,
    record: {
      day: '2026-12-01',
      customer: { id: 'c1', name: 'x', extra: {} },
      lines: [line('p1', 5)],
      extra: {},
      ...record,
    },
  }) as unknown as OrderDoc;

describe('againOver', () => {
  const drawn = doc('1', {});
  const mine = { ...boxesOf(drawn), note: 'mine' };

  it('sends again over theirs where nothing of the form changed, their other values kept', () => {
    const theirs = doc('2', { urgent: true, extra: { other: 1 } });
    // `other` is no field of the company, so the form does not hold it
    expect(againOver(drawn, theirs, mine, (one) => one.part !== 'own')).toEqual({
      version: '2',
      extra: { other: 1 },
    });
  });

  it('waits where something of the form changed', () => {
    const theirs = doc('2', { note: 'theirs' });
    expect(againOver(drawn, theirs, mine, () => true)).toBeNull();
    expect(againOver(drawn, theirs, mine, () => false)).not.toBeNull();
  });

  it('reads the boxes back from the body a save sent', () => {
    expect(
      boxesOfRequest({ customerId: 'c1', lines: mine.lines, extra: {}, note: 'mine' }, drawn),
    ).toEqual(mine);
    expect(
      boxesOfRequest({ walkIn: { name: 'An' }, lines: mine.lines, extra: {} }, drawn),
    ).toMatchObject({ walkInOn: true, customerId: '', buyer: { ...NOBODY, name: 'An' } });
    // a buyer with no name leaves the name box empty
    const unnamed = {
      name: 'Khách lẻ · 0903-111-001',
      unnamed: true as const,
      phone: '0903111001',
    };
    expect(boxesOfRequest({ walkIn: unnamed, lines: [], extra: {} }, drawn).buyer).toMatchObject({
      name: '',
      phone: '0903111001',
    });
    // a buyer's pin goes with the address it was set on
    const point = { lat: 10.5, lng: 106.5 };
    expect(
      boxesOfRequest(
        { walkIn: { name: 'An', address: '9 Lê Lợi', ...point }, lines: [], extra: {} },
        drawn,
      ).buyer.pin,
    ).toEqual({ ...point, address: '9 Lê Lợi' });
  });
});

describe('a picked line followed', () => {
  const cells = (size: string, quantity: number) => [{ of: { f1: size }, quantity }];
  const picked = (size: string, quantity = 5) => ({
    productId: 'p1',
    quantity,
    cells: cells(size, quantity),
  });
  const was = boxes({ lines: [picked('M')] });

  it('takes their cells where only they changed them, though the quantity stayed', () => {
    const now = boxes({ lines: [picked('L')] });
    const step = followOrder(was, now, was);
    expect(step.boxes.lines).toEqual([picked('L')]);
    expect(step.changes).toMatchObject([
      {
        part: 'line',
        was: { quantity: 5, cells: cells('M', 5) },
        now: { quantity: 5, cells: cells('L', 5) },
        typed: false,
      },
    ]);
  });

  it('keeps the person’s where both changed one line, quantity and cells together', () => {
    const mine = boxes({ lines: [picked('S', 2)] });
    const step = followOrder(was, boxes({ lines: [picked('L')] }), mine);
    expect(step.boxes.lines).toEqual([picked('S', 2)]);
    expect(step.changes).toMatchObject([{ typed: true, same: false }]);
    const same = followOrder(was, boxes({ lines: [picked('S', 2)] }), mine);
    expect(gather([], same.changes)).toEqual([]);
  });

  it('takes a line they unpicked, or added picked beside the person’s own', () => {
    const plain = { productId: 'p1', quantity: 5 };
    expect(followOrder(was, boxes({ lines: [plain] }), was).boxes.lines).toEqual([plain]);
    const mine = boxes({ lines: [picked('M'), line('p2', 1)] });
    const added = { ...picked('L'), productId: 'p3' };
    expect(followOrder(was, boxes({ lines: [picked('L'), added] }), mine).boxes.lines).toEqual([
      picked('L'),
      line('p2', 1),
      added,
    ]);
  });
});

describe('the message and the switch followed', () => {
  it('takes their words and their switch where the person moved neither, and keeps the person’s own', () => {
    const theirs = boxes({ noLines: true, message: 'của họ' });
    const taken = followOrder(WAS, theirs, WAS);
    expect(taken.boxes).toMatchObject({ noLines: true, message: 'của họ' });
    expect(taken.changes.map(({ part }) => part)).toContain('message');
    const kept = followOrder(theirs, boxes({ message: 'mới' }), boxes({ message: 'tôi' }));
    expect(kept.boxes.message).toBe('tôi');
    expect(kept.boxes).not.toHaveProperty('noLines');
  });

  it('reads them from a save that sent them, left out or taking the message off', () => {
    const drawn = doc('1', {
      customer: { id: 'c', extra: {} },
      day: '2026-12-20',
      lines: [],
      message: { text: 'cũ' },
      extra: {},
    });
    const sent = { lines: [], noLines: true as const, extra: {} };
    expect(boxesOfRequest(sent, drawn)).toMatchObject({ noLines: true, message: 'cũ' });
    expect(boxesOfRequest({ ...sent, message: null }, drawn)).not.toHaveProperty('message');
    expect(boxesOfRequest({ ...sent, message: { text: 'mới' } }, drawn).message).toBe('mới');
    expect(boxesOf(drawn)).toMatchObject({ noLines: true, message: 'cũ' });
  });
});

describe('the photos of a message followed', () => {
  it('takes theirs where the person did not move them, and keeps the person’s where they did', () => {
    const was = boxes({ photos: ['a'] });
    expect(followOrder(was, boxes({ photos: ['a', 'b'] }), was).boxes.photos).toEqual(['a', 'b']);
    expect(followOrder(was, boxes({}), was).boxes).not.toHaveProperty('photos');
    expect(
      followOrder(was, boxes({ photos: ['b'] }), boxes({ photos: ['c'] })).boxes.photos,
    ).toEqual(['c']);
  });

  it('are said where the other person changed them, and kept where this one did', () => {
    const was = boxes({ photos: ['a'] });
    const theirs = boxes({ photos: ['b'] });
    expect(followOrder(was, theirs, was).changes).toEqual([
      { part: 'photos', id: '', was: ['a'], now: ['b'], mine: ['a'], typed: false, same: false },
    ]);
    expect(followOrder(was, theirs, boxes({ photos: ['c'] })).changes[0].typed).toBe(true);
    expect(followOrder(was, was, theirs).changes).toEqual([]);
  });

  it('is what a draft’s save sent: the order’s where it sent no message, else what it sent', () => {
    const drawn = doc('1', { lines: [], message: { text: 'x', photos: ['a'] } });
    const sent = { customerId: 'c1', lines: [], extra: {} };
    expect(boxesOfRequest(sent, drawn)).toMatchObject({ message: 'x', photos: ['a'] });
    expect(boxesOfRequest({ ...sent, message: { photos: ['b'] } }, drawn)).toMatchObject({
      photos: ['b'],
    });
    expect(boxesOfRequest({ ...sent, message: null }, drawn)).not.toHaveProperty('photos');
  });
});
