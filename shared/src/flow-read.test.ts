import { describe, expect, it } from 'vitest';
import { DEMO_OWN_STATUSES, DEMO_TURNS, DEMO_WAREHOUSE } from './demo';
import {
  actedLanding,
  mayMove,
  movesFrom,
  REPACK_RULE,
  repackTo,
  statusColour,
  statusAct,
  statusActColour,
  statusColourOf,
  statusIcon,
  statusIconOf,
  statusWord,
  statusWordOf,
} from './flow-read';
import type { FlowConfig } from './flow-config';
import { FLOW_KINDS } from './kinds';
import type { Order } from './orders';
import { DEFAULT_FLOW } from './orders-flow';

const order = (state: string, status?: string) => ({
  id: 'O1',
  state,
  ...(status ? { status } : {}),
});
const delivery = (state: string, status?: string) => ({
  id: 'D1',
  state,
  ...(status ? { status } : {}),
  driver: { id: 'P1' },
});
const office = { root: false, permissions: { 'orders.canEdit': true } as const };
const driver = { root: false, permissions: {}, employeeId: 'P1' };
const other = { root: false, permissions: {}, employeeId: 'P2' };

describe('the company words on the read side', () => {
  it('own-statuses#12: a record reads in the company word of its status, in each language', () => {
    expect(statusWordOf(DEMO_OWN_STATUSES, 'order', order('confirmed', 'on-the-way'), 'vi')).toBe(
      'Đang giao',
    );
    expect(statusWordOf(DEMO_OWN_STATUSES, 'order', order('confirmed', 'on-the-way'), 'en')).toBe(
      'On its way',
    );
    expect(statusWordOf(DEMO_OWN_STATUSES, 'order', order('confirmed'), 'vi')).toBe('Chờ giao');
  });

  it('own-statuses#12: a removed status reads as its stage’s own, and a company with no word gives none', () => {
    expect(statusWordOf(DEMO_OWN_STATUSES, 'order', order('confirmed', 'gone'), 'vi')).toBe(
      'Chờ giao',
    );
    expect(statusWordOf(DEFAULT_FLOW, 'order', order('confirmed'), 'vi')).toBe('Mới');
    expect(
      statusWordOf({ kinds: {}, rules: [] }, 'order', order('confirmed'), 'vi'),
    ).toBeUndefined();
    expect(statusWord(DEMO_OWN_STATUSES, 'nothing', 'x', 'vi')).toBeUndefined();
  });
});

describe('the company colours on the read side', () => {
  it('status-colors#S2: a record reads in the colour of its status, in either kind', () => {
    expect(statusColourOf(DEMO_OWN_STATUSES, 'order', order('confirmed', 'on-the-way'))).toBe(
      'hue-3',
    );
    expect(statusColourOf(DEMO_OWN_STATUSES, 'request', delivery('waiting', 'picked-up'))).toBe(
      'hue-3',
    );
    expect(statusColour(DEMO_OWN_STATUSES, 'order', 'on-the-way')).toBe('hue-3');
  });

  it('status-colors#S2: a step with no colour, or a removed one, reads its stage’s own colour (credo’s, never a hex), and a name that is no stage’s, an inherited name and a kind the company lacks read none', () => {
    expect(statusColourOf(DEMO_OWN_STATUSES, 'order', order('confirmed'))).toBe('info');
    expect(statusColourOf(DEMO_OWN_STATUSES, 'order', order('confirmed', 'gone'))).toBe('info');
    expect(statusColourOf(DEFAULT_FLOW, 'order', order('draft'))).toBe('hue-1');
    expect(statusColourOf(DEFAULT_FLOW, 'order', order('confirmed', 'shipped'))).toBe('warning');
    expect(statusColour(DEMO_OWN_STATUSES, 'order', 'cancelled')).toBe('danger');
    expect(statusColour(DEMO_OWN_STATUSES, 'nothing', 'x')).toBeUndefined();
    expect(statusColour(DEMO_OWN_STATUSES, 'order', 'x')).toBeUndefined();
    expect(statusColour(DEMO_OWN_STATUSES, 'order', 'constructor')).toBeUndefined();
  });

  it('status-colors#S2: the icon reads as the colour does, the step’s own, else its stage’s, else none', () => {
    expect(statusIcon(DEFAULT_FLOW, 'order', 'shipped')).toBe('truck');
    expect(statusIcon(DEMO_OWN_STATUSES, 'order', 'confirmed')).toBe('file-plus');
    expect(statusIcon(DEMO_OWN_STATUSES, 'request', 'waiting')).toBe('clock');
    expect(statusIcon(DEMO_OWN_STATUSES, 'order', 'on-the-way')).toBeUndefined();
    expect(statusIcon(DEMO_OWN_STATUSES, 'order', 'constructor')).toBeUndefined();
    expect(statusIcon(DEMO_OWN_STATUSES, 'nothing', 'x')).toBeUndefined();
    expect(statusIconOf(DEFAULT_FLOW, 'order', order('confirmed', 'accepted'))).toBe(
      'circle-check',
    );
    expect(statusIconOf(DEMO_OWN_STATUSES, 'order', order('confirmed', 'gone'))).toBe('file-plus');
    expect(statusIconOf(DEFAULT_FLOW, 'order', order('draft'))).toBe('pencil');
  });

  it('status-colors#15: the demo company that names who presses gives each listed step the hue of its department', () => {
    const colours = DEMO_TURNS.flow.kinds.order.statuses.flatMap(({ key, colour }) =>
      colour ? [[key, colour]] : [],
    );
    expect(colours).toEqual([
      ['confirmed', 'hue-1'],
      ['prepared', 'hue-7'],
      ['on-the-way', 'hue-5'],
    ]);
  });
});

describe('the moves a person may make', () => {
  it('own-statuses#16: gives the statuses the map allows from where the record stands, with the company word', () => {
    expect(movesFrom(DEMO_OWN_STATUSES, 'order', order('confirmed'), office, 'vi')).toEqual([
      {
        key: 'on-the-way',
        word: 'Đang giao',
        act: 'Bắt đầu giao',
        actColour: 'hue-3',
        icon: undefined,
      },
    ]);
    expect(
      movesFrom(DEMO_OWN_STATUSES, 'order', order('confirmed', 'on-the-way'), office, 'en'),
    ).toEqual([
      {
        key: 'confirmed',
        word: 'To deliver',
        act: undefined,
        actColour: 'info',
        icon: 'file-plus',
      },
    ]);
  });

  it('given-status#5: a person is offered no move into or out of the step the give lands on', () => {
    const given = {
      ...DEMO_WAREHOUSE,
      kinds: {
        ...DEMO_WAREHOUSE.kinds,
        order: { ...DEMO_WAREHOUSE.kinds['order'], given: 'on-the-way' },
      },
    };
    const keys = (flow: FlowConfig, status: string) =>
      movesFrom(flow, 'order', order('confirmed', status), office, 'vi').map(({ key }) => key);
    expect(keys(DEMO_WAREHOUSE, 'prepared')).toEqual(['confirmed', 'on-the-way']);
    expect(keys(given, 'prepared')).toEqual(['confirmed']);
    expect(keys(given, 'on-the-way')).toEqual([]);
    expect(keys(given, 'confirmed')).toEqual(['prepared']);
  });

  it('own-statuses#16: a company that sets nothing offers the legacy default’s next step with its word, act, colour and icon; a company with no kind, or a record with no move from here, offers none', () => {
    expect(movesFrom(DEFAULT_FLOW, 'order', order('confirmed'), office, 'vi')).toEqual([
      {
        key: 'accepted',
        word: 'Đã xác nhận',
        act: 'Xác nhận',
        actColour: 'hue-3',
        icon: 'circle-check',
      },
    ]);
    expect(movesFrom(DEFAULT_FLOW, 'order', order('fulfilled'), office, 'vi')).toEqual([]);
    expect(movesFrom({ kinds: {}, rules: [] }, 'order', order('confirmed'), office, 'vi')).toEqual(
      [],
    );
    expect(movesFrom(DEMO_OWN_STATUSES, 'order', order('fulfilled'), office, 'vi')).toEqual([]);
  });

  it('flow-ux#18: gives the next statuses in the path’s order (the stage’s own first, then the config’s list), not in the order the ways were written', () => {
    const flow = {
      kinds: {
        order: {
          statuses: [
            { key: 'a', stage: 'confirmed', word: { vi: 'A', en: 'A' } },
            { key: 'b', stage: 'confirmed', word: { vi: 'B', en: 'B' } },
            { key: 'c', stage: 'confirmed', word: { vi: 'C', en: 'C' } },
          ],
          moves: [
            ['b', 'c'],
            ['b', 'a'],
            ['b', 'confirmed'],
          ] as [string, string][],
        },
      },
      rules: [],
    };
    expect(
      movesFrom(flow, 'order', order('confirmed', 'b'), office, 'vi').map(({ key }) => key),
    ).toEqual(['confirmed', 'a', 'c']);
  });

  it('own-statuses#16: a config that holds nothing for a kind offers no move for it', () => {
    expect(movesFrom({ kinds: {}, rules: [] }, 'order', order('confirmed'), office, 'vi')).toEqual(
      [],
    );
  });

  it('own-statuses#16: an order is moved by whoever edits orders, a delivery by its own driver or whoever edits deliveries', () => {
    expect(mayMove('order', order('confirmed'), office)).toBe(true);
    expect(mayMove('order', order('confirmed'), driver)).toBe(false);
    expect(mayMove('request', delivery('waiting'), driver)).toBe(true);
    expect(mayMove('request', delivery('waiting'), other)).toBe(false);
    expect(mayMove('request', delivery('waiting'), { root: false, permissions: {} })).toBe(false);
    expect(
      mayMove('request', delivery('waiting'), {
        root: false,
        permissions: { 'deliveries.canEdit': true },
      }),
    ).toBe(true);
    expect(movesFrom(DEMO_OWN_STATUSES, 'request', delivery('waiting'), other, 'vi')).toEqual([]);
    expect(movesFrom(DEMO_OWN_STATUSES, 'request', delivery('waiting'), driver, 'vi')).toEqual([
      {
        key: 'picked-up',
        word: 'Đang giao',
        act: 'Đã lấy hàng',
        actColour: 'hue-3',
        icon: undefined,
      },
    ]);
  });

  it('status-colors#S8: a move gives the act in the person’s language, none where the company named none, and none for a way back to the order’s own confirmed whatever was named', () => {
    const named = {
      kinds: {
        order: {
          statuses: [
            {
              key: 'confirmed',
              stage: 'confirmed',
              word: { vi: 'Chờ', en: 'Wait' },
              act: { vi: 'Chốt đơn', en: 'Lock it' },
              actColour: 'danger' as const,
            },
            {
              key: 'a',
              stage: 'confirmed',
              word: { vi: 'A', en: 'A' },
              colour: 'hue-4' as const,
              act: { vi: 'Làm A', en: 'Do A' },
              actColour: 'hue-2' as const,
            },
            { key: 'b', stage: 'confirmed', word: { vi: 'B', en: 'B' } },
          ],
          moves: [
            ['a', 'confirmed'],
            ['a', 'b'],
            ['confirmed', 'a'],
          ] as [string, string][],
        },
        request: {
          statuses: [
            {
              key: 'waiting',
              stage: 'waiting',
              word: { vi: 'Chờ', en: 'Wait' },
              act: { vi: 'Chờ lại', en: 'Wait again' },
            },
            { key: 'c', stage: 'waiting', word: { vi: 'C', en: 'C' } },
          ],
          moves: [['c', 'waiting']] as [string, string][],
        },
      },
      rules: [],
    };
    expect(movesFrom(named, 'order', order('confirmed', 'a'), office, 'vi')).toEqual([
      { key: 'confirmed', word: 'Chờ', act: undefined, actColour: 'info', icon: 'file-plus' },
      { key: 'b', word: 'B', act: undefined, actColour: undefined, icon: undefined },
    ]);
    expect(movesFrom(named, 'order', order('confirmed'), office, 'en')).toEqual([
      { key: 'a', word: 'A', act: 'Do A', actColour: 'hue-4', icon: undefined },
    ]);
    expect(movesFrom(named, 'request', delivery('waiting', 'c'), driver, 'vi')).toEqual([
      { key: 'waiting', word: 'Chờ', act: 'Chờ lại', actColour: 'hue-9', icon: 'clock' },
    ]);
    expect(statusAct(named, 'order', 'confirmed', 'vi')).toBe('Chốt đơn');
    expect(statusAct(named, 'order', 'b', 'vi')).toBeUndefined();
    expect(statusAct(named, 'nothing', 'b', 'vi')).toBeUndefined();
    // the button is drawn in the status's own colour: the stored `actColour` changes no look
    expect(statusActColour(named, 'order', 'a')).toBe('hue-4');
    expect(statusActColour(named, 'order', 'confirmed')).toBe('info');
    expect(statusActColour(named, 'order', 'b')).toBeUndefined();
    expect(statusActColour(named, 'nothing', 'b')).toBeUndefined();
  });

  it('status-colors#15: the demo company names the act of its two Đang giao steps, and no stage’s own step', () => {
    const acts = (kind: 'order' | 'request') =>
      DEMO_OWN_STATUSES.kinds[kind].statuses.flatMap(({ key, act }) =>
        act ? [[key, act.vi]] : [],
      );
    expect(acts('order')).toEqual([['on-the-way', 'Bắt đầu giao']]);
    expect(acts('request')).toEqual([['picked-up', 'Đã lấy hàng']]);
  });

  it('status-colors#15: the demo company colours the delivery’s Đã lấy hàng button with its step’s hue, and no other button', () => {
    const coloured = (kind: 'order' | 'request') =>
      DEMO_OWN_STATUSES.kinds[kind].statuses.flatMap(({ key, actColour }) =>
        actColour ? [[key, actColour]] : [],
      );
    expect(coloured('order')).toEqual([]);
    expect(coloured('request')).toEqual([['picked-up', 'hue-3']]);
  });
});

describe('office-act#1: the buttons a rule and a person both press', () => {
  it('names the order’s fulfil at its finish stage and no button at any other stage or kind', () => {
    expect(actedLanding(FLOW_KINDS, 'order', 'fulfilled')).toEqual(['fulfil']);
    expect(actedLanding(FLOW_KINDS, 'order', 'confirmed')).toEqual([]);
    expect(actedLanding(FLOW_KINDS, 'request', 'delivered')).toEqual([]);
  });
});

describe('where a correction of the goods takes an order (repack)', () => {
  it('goes back to the confirmed status from a step past it, for other goods alone', () => {
    const line = { productId: 'P1', quantity: 2 };
    const at = (status?: string) =>
      ({ state: 'confirmed', lines: [line], ...(status ? { status } : {}) }) as unknown as Order;
    const other = [{ ...line, quantity: 3 }];
    expect(repackTo(DEFAULT_FLOW, at('ready'), other)).toEqual({
      status: 'confirmed',
      rule: REPACK_RULE,
    });
    expect(repackTo(DEFAULT_FLOW, at('ready'), [line])).toBeUndefined();
    expect(repackTo(DEFAULT_FLOW, at(), other)).toBeUndefined();

    // another size at the same quantity is another good; the same cells are not
    const cells = (size: string) => [{ of: { size }, quantity: 2 }];
    const picked = {
      ...at('ready'),
      lines: [{ ...line, picks: { fields: [], cells: cells('L') } }],
    };
    expect(
      repackTo(DEFAULT_FLOW, picked as unknown as Order, [{ ...line, cells: cells('XL') }]),
    ).toEqual({ status: 'confirmed', rule: REPACK_RULE });
    expect(
      repackTo(DEFAULT_FLOW, picked as unknown as Order, [{ ...line, cells: cells('L') }]),
    ).toBeUndefined();

    // products typed on an order that had none are written down, not changed
    expect(repackTo(DEFAULT_FLOW, { ...at('ready'), lines: [] }, other)).toBeUndefined();
  });

  it('a changed message goes back a step, on an order with no lines alone', () => {
    const message = { text: '10 áo đen' };
    const bare = { state: 'confirmed', status: 'ready', lines: [], message } as unknown as Order;
    const back = { status: 'confirmed', rule: REPACK_RULE };
    const lines = [{ productId: 'P1', quantity: 2 }] as unknown as Order['lines'];
    expect(repackTo(DEFAULT_FLOW, bare, [], { text: '12 áo đen' })).toEqual(back);
    expect(repackTo(DEFAULT_FLOW, bare, [], null)).toEqual(back);
    // left out or sent as it is, it did not change
    expect(repackTo(DEFAULT_FLOW, bare, [])).toBeUndefined();
    expect(repackTo(DEFAULT_FLOW, bare, [], { ...message })).toBeUndefined();
    expect(repackTo(DEFAULT_FLOW, bare, lines, message)).toBeUndefined();
    // a photo alone changed is a change
    const photo = { ...message, photos: ['p1'] };
    expect(
      repackTo(DEFAULT_FLOW, { ...bare, message: photo }, [], { ...message, photos: ['p2'] }),
    ).toEqual(back);
    expect(repackTo(DEFAULT_FLOW, { ...bare, message: photo }, [], { ...photo })).toBeUndefined();
    // with lines, the lines are the order
    expect(repackTo(DEFAULT_FLOW, { ...bare, lines }, lines, null)).toBeUndefined();
  });
});
