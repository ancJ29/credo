import { DEFAULT_LINE, type Line } from '@credo/shared';
import { demoKindOf } from '@credo/shared/demo-kinds';
import { describe, expect, it } from 'vitest';
import { actOfRow, goodsMark, lineRows, type StepRow, withStep } from './lineView';

const SPORTSWEAR = demoKindOf('sportswear')!.flow!.line;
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
    expect(next.left!.order).toEqual({ word: both('Trên đường') });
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
