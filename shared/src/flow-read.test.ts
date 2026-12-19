import { describe, expect, it } from 'vitest';
import { DEMO_OWN_STATUSES, DEMO_STAFF_SETUP, DEMO_TURNS } from './demo';
import {
  isTurnOf,
  mayMove,
  movesFrom,
  setsTurns,
  statusColour,
  statusAct,
  statusActColour,
  statusColourOf,
  statusTurn,
  statusWord,
  statusWordOf,
} from './flow-read';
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
    expect(statusWordOf(DEFAULT_FLOW, 'order', order('confirmed'), 'vi')).toBeUndefined();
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

  it('status-colors#S2: a step with no colour, a removed step, an unlisted stage and a kind the company lacks read none, so the stage’s colour stands', () => {
    expect(statusColourOf(DEMO_OWN_STATUSES, 'order', order('confirmed'))).toBeUndefined();
    expect(statusColourOf(DEMO_OWN_STATUSES, 'order', order('confirmed', 'gone'))).toBeUndefined();
    expect(statusColourOf(DEFAULT_FLOW, 'order', order('draft'))).toBeUndefined();
    expect(statusColour(DEMO_OWN_STATUSES, 'nothing', 'x')).toBeUndefined();
  });

  it('status-colors#15: the demo company that names turns gives each step the hue of its department', () => {
    const hues = DEMO_TURNS.kinds.order.statuses.flatMap(({ turn, colour }) => {
      const slot = DEMO_STAFF_SETUP.departments.find(({ id }) => id === turn)?.colourSlot;
      return turn ? [[colour, `hue-${slot}`]] : [];
    });
    expect(hues).toHaveLength(3);
    for (const [colour, hue] of hues) expect(colour).toBe(hue);
  });
});

describe('the moves a person may make', () => {
  it('own-statuses#16: gives the statuses the map allows from where the record stands, with the company word', () => {
    expect(movesFrom(DEMO_OWN_STATUSES, 'order', order('confirmed'), office, 'vi')).toEqual([
      { key: 'on-the-way', word: 'Đang giao', act: 'Bắt đầu giao', actColour: undefined },
    ]);
    expect(
      movesFrom(DEMO_OWN_STATUSES, 'order', order('confirmed', 'on-the-way'), office, 'en'),
    ).toEqual([{ key: 'confirmed', word: 'To deliver', act: undefined, actColour: undefined }]);
  });

  it('own-statuses#16: a company that sets nothing, or a record with no move from here, offers none', () => {
    expect(movesFrom(DEFAULT_FLOW, 'order', order('confirmed'), office, 'vi')).toEqual([]);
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
      { key: 'picked-up', word: 'Đang giao', act: 'Đã lấy hàng', actColour: 'hue-3' },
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
      { key: 'confirmed', word: 'Chờ', act: undefined, actColour: undefined },
      { key: 'b', word: 'B', act: undefined, actColour: undefined },
    ]);
    expect(movesFrom(named, 'order', order('confirmed'), office, 'en')).toEqual([
      { key: 'a', word: 'A', act: 'Do A', actColour: 'hue-2' },
    ]);
    expect(movesFrom(named, 'request', delivery('waiting', 'c'), driver, 'vi')).toEqual([
      { key: 'waiting', word: 'Chờ', act: 'Chờ lại', actColour: undefined },
    ]);
    expect(statusAct(named, 'order', 'confirmed', 'vi')).toBe('Chốt đơn');
    expect(statusAct(named, 'order', 'b', 'vi')).toBeUndefined();
    expect(statusAct(named, 'nothing', 'b', 'vi')).toBeUndefined();
    expect(statusActColour(named, 'order', 'a')).toBe('hue-2');
    expect(statusActColour(named, 'order', 'confirmed')).toBe('danger');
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

describe('whose turn it is', () => {
  const D1 = 'd-warehouse';
  const D2 = 'd-office';
  const turned = {
    ...DEMO_OWN_STATUSES,
    kinds: {
      ...DEMO_OWN_STATUSES.kinds,
      order: {
        ...DEMO_OWN_STATUSES.kinds.order,
        statuses: DEMO_OWN_STATUSES.kinds.order.statuses.map((one) =>
          one.key === 'on-the-way' ? { ...one, turn: D1 } : one,
        ),
      },
      request: {
        ...(DEMO_OWN_STATUSES.kinds.request ?? { statuses: [], moves: [] }),
        statuses: [
          {
            key: 'waiting',
            stage: 'waiting',
            word: { vi: 'Chờ', en: 'Waiting' },
            turn: D2,
          },
        ],
      },
    },
  };

  it('reads the turn of a status, none where it names none or the kind is not the company’s', () => {
    expect(statusTurn(turned, 'order', 'on-the-way')).toBe(D1);
    expect(statusTurn(turned, 'order', 'confirmed')).toBeUndefined();
    expect(statusTurn(turned, 'nothing', 'x')).toBeUndefined();
  });

  it('says whether a company sets any turn', () => {
    expect(setsTurns(turned)).toBe(true);
    expect(setsTurns(DEMO_OWN_STATUSES)).toBe(false);
    expect(setsTurns(DEFAULT_FLOW)).toBe(false);
  });

  it('is a department’s turn on the order’s own status or on its live delivery’s, never for no department', () => {
    expect(isTurnOf(turned, D1, order('confirmed', 'on-the-way'))).toBe(true);
    expect(isTurnOf(turned, D2, order('confirmed', 'on-the-way'))).toBe(false);
    expect(isTurnOf(turned, D2, order('confirmed'), delivery('waiting'))).toBe(true);
    expect(isTurnOf(turned, D1, order('confirmed'), delivery('waiting'))).toBe(false);
    expect(isTurnOf(turned, D1, order('confirmed'), null)).toBe(false);
    expect(isTurnOf(turned, null, order('confirmed', 'on-the-way'))).toBe(false);
    expect(isTurnOf(turned, undefined, order('confirmed', 'on-the-way'))).toBe(false);
  });
});
