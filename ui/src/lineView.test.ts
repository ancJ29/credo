import { DEFAULT_LINE, type Line } from '@credo/shared';
import { demoKindOf } from '@credo/shared/demo-kinds';
import i18next from 'i18next';
import { describe, expect, it } from 'vitest';
import { DICTIONARIES } from './i18n';
import {
  actOfRow,
  credoButton,
  goodsMark,
  lineRows,
  movedStep,
  newStepKey,
  type StepRow,
  withNewStep,
  withoutStep,
  withStep,
} from './lineView';

const way = (vi: string, en: string) => ({ vi, en });
/** A shop whose give takes no step of the order's own, whose cancel it never named. */
const SPORTSWEAR: Line = {
  draft: { word: way('Nháp', 'Draft') },
  confirmed: { word: way('Chờ soạn hàng', 'To prepare'), act: way('Xác nhận', 'Confirm') },
  steps: [{ key: 'prepared', word: way('Có hàng', 'Ready'), act: way('Soạn', 'Prepare') }],
  given: { note: { word: way('Chờ lấy hàng', 'To pick up'), act: way('Giao', 'Deliver') } },
  left: {
    note: {
      word: way('Đang giao', 'On its way'),
      act: way('Bắt đầu giao', 'Start delivery'),
      colour: 'hue-3',
      icon: 'truck-delivery',
    },
    order: { word: way('Đang giao', 'On its way'), colour: 'hue-3', icon: 'truck-delivery' },
  },
  delivered: {
    note: { word: way('Đã giao', 'Delivered'), act: way('Đã giao', 'Delivered') },
    order: { word: way('Hoàn tất', 'Done'), act: way('Đã giao', 'Delivered') },
  },
};
const HARDWARE = demoKindOf('hardware')!.flow!.line;
const both = (word: string) => ({ vi: word, en: word });
/** The page's words of a step, as a test names them. */
const wordOf = (kind: StepRow['kind'], key: string) =>
  kind === 'order' && key === 'fulfilled' ? both('Hoàn tất') : both(`${key}`);
const row = (line: Line, kind: StepRow['kind'], key: string) =>
  lineRows(line)[kind].find((one) => one.key === key)!;

describe('the rows of a line', () => {
  it('are the order’s steps, then the delivery’s, each with the order’s status that goes with it', () => {
    const { order, request } = lineRows(SPORTSWEAR);
    expect(order.map(({ key }) => key)).toEqual(['draft', 'confirmed', 'prepared']);
    expect(request).toEqual([
      { kind: 'request', key: 'waiting', order: undefined },
      { kind: 'request', key: 'left', order: 'left' },
      { kind: 'request', key: 'delivered', order: 'fulfilled' },
      { kind: 'request', key: 'cancelled', order: 'cancelled' },
    ]);
  });

  it('name no "left" for a line that records none', () => {
    const { left: _left, ...rest } = DEFAULT_LINE;
    expect(lineRows(rest).request.map(({ key }) => key)).toEqual([
      'waiting',
      'delivered',
      'cancelled',
    ]);
  });

  it('mark where the goods are held and leave, at those two steps alone', () => {
    const marked = [...lineRows(HARDWARE).order, ...lineRows(HARDWARE).request].flatMap((one) => {
      const mark = goodsMark(HARDWARE, one);
      return mark ? [[one.kind, one.key, mark]] : [];
    });
    expect(marked).toEqual([
      ['order', 'confirmed', 'held'],
      ['request', 'left', 'out'],
    ]);
    expect(goodsMark(DEFAULT_LINE, row(DEFAULT_LINE, 'order', 'confirmed'))).toBeUndefined();
  });

  it('say the words the company gave each step’s button, the give’s from the note where the order takes no step', () => {
    const vi = (kind: StepRow['kind'], key: string) =>
      actOfRow(SPORTSWEAR, row(SPORTSWEAR, kind, key))?.vi;
    expect(vi('order', 'draft')).toBeUndefined();
    expect(vi('order', 'confirmed')).toBe('Xác nhận');
    expect(vi('order', 'prepared')).toBe('Soạn');
    expect(vi('request', 'waiting')).toBe('Giao');
    expect(vi('request', 'left')).toBe('Bắt đầu giao');
    expect(vi('request', 'cancelled')).toBeUndefined();
  });
});

describe('credo’s own words for a step’s button', () => {
  it('are the press’s where credo names it, else the move to the step’s name', async () => {
    const i18n = i18next.createInstance();
    await i18n.init({ lng: 'en', resources: { en: { translation: DICTIONARIES.en } } });
    const say = (kind: StepRow['kind'], key: string) =>
      credoButton({ kind, key }, i18n.t, 'Packed');
    const { orders, flow } = DICTIONARIES.en;

    expect(say('order', 'draft')).toBe(flow.button.order.reopen);
    expect(say('order', 'confirmed')).toBe(orders.confirmAlone);
    expect(say('order', 'prepared')).toBe(orders.nextTo.replace('{{status}}', 'Packed'));
    expect(say('request', 'waiting')).toBe(orders.confirm);
    expect(say('request', 'left')).toBe(orders.nextTo.replace('{{status}}', 'Packed'));
    expect(say('request', 'delivered')).toBe(flow.button.request.deliver);
    expect(say('request', 'cancelled')).toBe(flow.button.order.cancel);
  });
});

describe('a step changed', () => {
  const change = (line: Line, kind: StepRow['kind'], key: string, changed: object) =>
    withStep(line, row(line, kind, key), changed, wordOf);

  it('renames an own step and its button, leaving its key, so who presses and the goods stay', () => {
    const next = change(HARDWARE, 'order', 'prepared', { word: both('Xong'), act: both('Làm') });
    expect(next.steps).toEqual([{ ...HARDWARE.steps[0], word: both('Xong'), act: both('Làm') }]);
    expect(next.stock).toEqual(HARDWARE.stock);
    expect(change(HARDWARE, 'order', 'prepared', { act: null }).steps[0]).not.toHaveProperty('act');
  });

  it('gives a step the line says nothing of the words the page showed', () => {
    const { confirmed: _confirmed, ...rest } = SPORTSWEAR;
    expect(change(rest, 'order', 'confirmed', { colour: 'hue-2' }).confirmed).toEqual({
      word: both('confirmed'),
      colour: 'hue-2',
    });
  });

  it('says the driver takes the goods first at "the goods left" alone, and takes it off with the step', () => {
    const at = (line: Line, changed: object) => change(line, 'request', 'left', changed);
    const ticked = at(SPORTSWEAR, { first: true });
    expect(ticked.left).toEqual({ ...SPORTSWEAR.left, first: true });
    expect(at(ticked, { colour: 'hue-2' }).left).toHaveProperty('first', true);
    expect(at(ticked, { first: false }).left).toEqual(SPORTSWEAR.left);
    expect(at(ticked, { records: false })).not.toHaveProperty('left');
  });

  it('renames a delivery step and the order’s name with it where they read the same', () => {
    const same = (kind: StepRow['kind']) => both(kind === 'order' ? 'Đang giao' : 'Đang giao');
    const next = withStep(
      SPORTSWEAR,
      row(SPORTSWEAR, 'request', 'left'),
      { word: both('Trên đường'), act: both('Đi') },
      (kind) => same(kind),
    );
    expect(next.left!.note.word).toEqual(both('Trên đường'));
    expect(next.left!.note.act).toEqual(both('Đi'));
    // the order's own colour and icon stay with it
    expect(next.left!.order).toEqual({
      word: both('Trên đường'),
      colour: 'hue-3',
      icon: 'truck-delivery',
    });
  });

  it('leaves the order’s own name where it reads another', () => {
    const next = change(SPORTSWEAR, 'request', 'delivered', {
      word: both('Đã nhận'),
      colour: 'hue-4',
    });
    expect(next.delivered!.note).toMatchObject({ word: both('Đã nhận'), colour: 'hue-4' });
    expect(next.delivered!.order).toEqual(SPORTSWEAR.delivered!.order);
  });

  it('gives the order’s button the new words with the note’s where the two said the same', () => {
    const next = change(SPORTSWEAR, 'request', 'delivered', { act: both('Xong') });
    expect(next.delivered!.order!.act).toEqual(both('Xong'));
    expect(next.delivered!.note!.act).toEqual(both('Xong'));
  });

  it('names the order’s cancel button, never the note’s', () => {
    const next = change(SPORTSWEAR, 'request', 'cancelled', { act: both('Bỏ') });
    expect(next.cancelled!.order).toEqual({ word: both('cancelled'), act: both('Bỏ') });
    expect(next.cancelled).not.toHaveProperty('note');
  });

  it('names the give on the note, and the order’s own give where it reads one', () => {
    const plain = change(SPORTSWEAR, 'request', 'waiting', { act: both('Gửi') });
    expect(plain.given!.note!.act).toEqual(both('Gửi'));
    expect(plain.given).not.toHaveProperty('order');
    const two: Line = {
      ...SPORTSWEAR,
      given: { order: { word: both('Đang giao'), act: both('Giao') } },
    };
    const next = change(two, 'request', 'waiting', { act: both('Gửi') });
    expect(next.given!.order!.act).toEqual(both('Gửi'));
    expect(next.given!.note!.act).toEqual(both('Gửi'));
  });

  it('writes nothing for a change of nothing', () => {
    expect(change(SPORTSWEAR, 'request', 'left', {})).toEqual(SPORTSWEAR);
  });
});

describe('the count’s words', () => {
  it('stay while a step counts, and go with the tick, unticked or lost to a move or a removal', () => {
    const counting: Line = {
      ...SPORTSWEAR,
      steps: [
        ...SPORTSWEAR.steps,
        { key: 'short', word: both('Thiếu'), aside: true },
        { key: 'boxed', word: both('Đóng hộp') },
      ],
      count: 'prepared',
      countAct: both('Cân bánh'),
    };
    const change = (changed: object) =>
      withStep(counting, row(counting, 'order', 'prepared'), changed, wordOf);
    const short = 'short';

    expect(change({ countAct: both('Đếm') }).countAct).toEqual(both('Đếm'));
    expect(change({ countAct: null })).not.toHaveProperty('countAct');
    expect(change({ count: false })).not.toHaveProperty('countAct');
    expect(change({ colour: 'hue-2' }).countAct).toEqual(both('Cân bánh'));
    for (const next of [movedStep(counting, short, -1), withoutStep(counting, short)]) {
      expect(next).not.toHaveProperty('count');
      expect(next).not.toHaveProperty('countAct');
    }
  });
});

describe('a step’s icon', () => {
  it('goes with the note’s and the order’s look as the colour does, and is taken off', () => {
    const change = (line: Line, key: string, changed: object) =>
      withStep(line, row(line, 'request', key), changed, () => both('Đang giao'));
    const picked = change(SPORTSWEAR, 'left', { icon: 'package' });
    expect([picked.left!.note.icon, picked.left!.order!.icon]).toEqual(['package', 'package']);
    const off = change(picked, 'left', { icon: null });
    expect(off.left!.note).not.toHaveProperty('icon');
    expect(off.left!.order).not.toHaveProperty('icon');
    expect(off.left!.note.colour).toBe('hue-3');
  });

  it('is kept beside the name of an order in part with its colour, and is nothing without that name', () => {
    const at = (line: Line, changed: object) =>
      withStep(line, row(line, 'request', 'delivered'), changed, wordOf);
    const named = at(SPORTSWEAR, { parted: both('Một phần'), partedColour: 'hue-2' });
    expect(named.parted).toEqual({ word: both('Một phần'), colour: 'hue-2' });
    const drawn = at(named, { partedIcon: 'truck' });
    expect(drawn.parted).toEqual({ word: both('Một phần'), colour: 'hue-2', icon: 'truck' });
    expect(at(drawn, { partedIcon: null }).parted).toEqual(named.parted);
    expect(at(SPORTSWEAR, { partedIcon: 'truck' })).not.toHaveProperty('parted');
    expect(at(SPORTSWEAR, { parted: both('Một phần'), partedIcon: 'truck' }).parted).toEqual({
      word: both('Một phần'),
      icon: 'truck',
    });
  });
});

describe('the shop’s own steps', () => {
  const extra = { key: 'step-b', word: both('Đã gói') };
  const two = withNewStep(HARDWARE, extra);
  const keys = (line: Line) => line.steps.map(({ key }) => key);

  it('takes a new step after its last, moves one a place and takes one off, the goods’ moments untouched', () => {
    expect(keys(two)).toEqual(['prepared', 'step-b']);
    expect(keys(movedStep(two, 'step-b', -1))).toEqual(['step-b', 'prepared']);
    expect(keys(movedStep(two, 'prepared', 1))).toEqual(['step-b', 'prepared']);
    expect(keys(withoutStep(two, 'step-b'))).toEqual(['prepared']);
    for (const next of [two, movedStep(two, 'step-b', -1), withoutStep(two, 'prepared')]) {
      expect(next.stock).toEqual(HARDWARE.stock);
    }
  });

  it('takes a new step before the one orders are given from, where that one ends the path', () => {
    const given: Line = {
      ...two,
      steps: [...two.steps, { key: 'side', aside: true, word: both('Thiếu') }],
      giveFrom: 'step-b',
    };
    const added = { key: 'step-c', word: both('Dán nhãn') };
    expect(keys(withNewStep(given, added))).toEqual(['prepared', 'step-c', 'step-b', 'side']);
    expect(keys(withNewStep({ ...given, giveFrom: 'prepared' }, added))).toEqual([
      'prepared',
      'step-b',
      'side',
      'step-c',
    ]);
  });

  it('holds goods from the confirm where the step they were held from is taken off', () => {
    const held: Line = { ...HARDWARE, stock: { hold: 'prepared', out: 'delivered' } };
    expect(withoutStep(held, 'prepared').stock).toEqual({ hold: 'confirmed', out: 'delivered' });
  });

  it('gives a new step a key nothing has had', () => {
    const made = ['a', 'b', 'c'];
    expect(newStepKey(new Set(['step-a', 'step-b']), () => made.shift()!)).toBe('step-c');
  });
});

describe('the delivery’s sheet', () => {
  const change = (line: Line, key: string, changed: object) =>
    withStep(line, row(line, 'request', key), changed, wordOf);

  it('takes the step the goods left off, the goods then leaving as the customer has them', () => {
    const next = change(HARDWARE, 'left', { records: false, word: both('x') });
    expect(next).not.toHaveProperty('left');
    expect(next.stock).toEqual({ hold: 'confirmed', out: 'delivered' });
    expect(change(SPORTSWEAR, 'waiting', { records: false })).not.toHaveProperty('stock');
    const delivered: Line = { ...HARDWARE, stock: { hold: null, out: 'delivered' } };
    expect(change(delivered, 'left', { records: false }).stock).toEqual(delivered.stock);
  });

  it('keeps what was typed on the give’s sheet where the leaving is switched off there', () => {
    const next = change(HARDWARE, 'waiting', {
      records: false,
      word: both('Chờ xe'),
      act: both('Giao'),
    });
    expect(next).not.toHaveProperty('left');
    expect(next.given!.note).toMatchObject({ word: both('Chờ xe'), act: both('Giao') });
  });

  it('keeps the step somebody has just switched the leaving on with', () => {
    const theirs = {
      ...SPORTSWEAR,
      left: { note: { word: both('x'), act: both('y') } },
    };
    expect(change(theirs, 'waiting', { records: true }).left).toEqual(theirs.left);
  });

  it('records the leaving again with credo’s words', () => {
    const { left: _left, ...rest } = SPORTSWEAR;
    expect(change(rest, 'waiting', { records: true }).left).toEqual(DEFAULT_LINE.left);
  });

  it('gives the order its own name at a delivery step, in the note’s colour where it had none', () => {
    const next = change(SPORTSWEAR, 'waiting', { orderWord: both('Đang giao') });
    expect(next.given!.order).toEqual({ word: both('Đang giao') });
    expect(next.given!.note).toEqual(SPORTSWEAR.given!.note);
    expect(change(SPORTSWEAR, 'delivered', { orderWord: both('Xong') }).delivered!.order).toEqual({
      ...SPORTSWEAR.delivered!.order,
      word: both('Xong'),
    });
    const { given: _given, ...none } = SPORTSWEAR;
    expect(change(none, 'waiting', { orderWord: both('Chờ') }).given).toEqual({
      order: { word: both('Chờ') },
    });
  });

  it('takes the order’s name off: the order keeps its step, the give’s words staying on the button', () => {
    const two: Line = {
      ...SPORTSWEAR,
      given: { order: { word: both('Đang giao'), act: both('Đi giao') } },
    };
    expect(change(two, 'waiting', { orderWord: null }).given).toEqual({
      note: { word: both('waiting'), act: both('Đi giao') },
    });
    expect(change(SPORTSWEAR, 'left', { orderWord: null }).left).toEqual({
      note: SPORTSWEAR.left!.note,
    });
  });

  it('takes the order’s name off an end: credo’s word, its button’s words kept', () => {
    expect(change(SPORTSWEAR, 'delivered', { orderWord: null }).delivered!.order).toEqual({
      word: {
        vi: DICTIONARIES.vi.orders.state.fulfilled,
        en: DICTIONARIES.en.orders.state.fulfilled,
      },
      act: SPORTSWEAR.delivered!.order!.act,
    });
    const bare: Line = { ...SPORTSWEAR, delivered: { order: { word: both('Xong') } } };
    expect(change(bare, 'delivered', { orderWord: null }).delivered).toEqual({});
  });
});

describe('how a step is gone by', () => {
  const line: Line = {
    steps: [
      { key: 'a', word: both('A') },
      { key: 'b', word: both('B') },
    ],
  };
  const change = (from: Line, key: string, changed: object) =>
    withStep(from, row(from, 'order', key), changed, wordOf);

  it('sets and takes off the step orders are given from and the one what is left goes to', () => {
    const given = change(line, 'b', { giveFrom: true, rest: true });
    expect([given.giveFrom, given.rest]).toEqual(['b', 'b']);
    expect(change(given, 'a', { giveFrom: true }).giveFrom).toBe('a');
    const off = change(given, 'b', { giveFrom: false, rest: false });
    expect(off).toEqual(line);
  });

  it('makes a side step, which orders are then not given from, and puts it back on the path', () => {
    const given = change(line, 'b', { giveFrom: true });
    const side = change(given, 'b', { aside: true });
    expect(side.steps[1].aside).toBe(true);
    expect(side).not.toHaveProperty('giveFrom');
    expect(change(side, 'b', { aside: false })).toEqual(line);
  });

  it('names how an order delivered in part reads, at "delivered", keeping its colour, and takes the name off', () => {
    const at = (from: Line, changed: object) =>
      withStep(from, row(from, 'request', 'delivered'), changed, wordOf);
    const named = at(
      { ...line, parted: { word: both('x'), colour: 'hue-8' } },
      {
        parted: both('Một phần'),
      },
    );
    expect(named.parted).toEqual({ word: both('Một phần'), colour: 'hue-8' });
    expect(at(named, { parted: null })).toEqual(line);
  });

  it('ticks the step goods are counted at, and takes the tick off where a change leaves the line refused', () => {
    const counting: Line = {
      steps: [
        { key: 'a', word: both('A') },
        { key: 's', word: both('S'), aside: true },
        { key: 'b', word: both('B') },
      ],
    };
    const ticked = change(counting, 'a', { count: true });
    expect(ticked.count).toBe('a');
    expect(change(ticked, 'a', { count: false })).toEqual(counting);
    for (const broken of [
      change(ticked, 's', { aside: false }),
      change(ticked, 'a', { aside: true }),
      movedStep(ticked, 's', 1),
      withoutStep(ticked, 'b'),
      withoutStep(ticked, 'a'),
    ]) {
      expect(broken).not.toHaveProperty('count');
    }
    expect(movedStep(ticked, 'b', -1)).not.toHaveProperty('count');
    expect(withNewStep(ticked, { key: 'n', word: both('N') }).count).toBe('a');
  });

  it('takes the give and the rest with a step taken off, so that the line is never refused', () => {
    const given: Line = { ...line, giveFrom: 'b', rest: 'b' };
    expect(withoutStep(given, 'b')).toEqual({ steps: [line.steps[0]] });
    expect(withoutStep(given, 'a')).toMatchObject({ giveFrom: 'b', rest: 'b' });
  });
});
