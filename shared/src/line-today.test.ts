// What a shop of each kind sees on an order and on its delivery note, story by story, after every press:
// the words, the buttons each department is offered, and the two stock figures. The presses are made as the
// routes make them, over the engine, so the same stories read any config the kinds are given.
import { describe, expect, it } from 'vitest';
import { demoId } from './demo';
import { DEMO_KINDS, type DemoKind, demoSteps } from './demo-kinds';
import { flowKey, run, statusOf } from './flow';
import { DEFAULT_LINE, flowOfLine } from './line';
import MOVED from './line-moved.json' with { type: 'json' };
import TODAY from './line-today.json' with { type: 'json' };
import { type FlowConfig, type FlowRecord, statusStages } from './flow-config';
import { statusWord, movesFrom } from './flow-read';
import { FLOW_KINDS } from './kinds';
import {
  awaitsOffice,
  awaitsOutside,
  mayGoOutside,
  mayReopen,
  type Order,
  splitRest,
} from './orders';
import { givenAt, outsideSentAt } from './orders-flow';
import { layersOf, resolvePermissions } from './permissions';
import { mayPress, type Press, type Presses, type PressWho } from './presses';

type Shop = { config: FlowConfig; presses: Presses };
type Departments = { id: string; name: string; colourSlot: number }[];

const departmentsOf = (kind: DemoKind): Departments =>
  kind.staff.departments.map((unit, at) => ({
    name: unit.name,
    id: demoId(at + 1),
    colourSlot: at + 1,
  }));

function peopleOf(kind: DemoKind, departments: Departments) {
  const setup = {
    departments: departments.map((unit, at) => ({ ...kind.staff.departments[at], ...unit })),
    positions: [],
    base: kind.staff.base,
  };
  return [
    { name: 'owner', who: { root: true, permissions: {}, employeeId: 'own' } as PressWho },
    ...departments.map(({ id, name }) => ({
      name,
      who: {
        root: false,
        employeeId: 'p',
        department: id,
        permissions: resolvePermissions(
          layersOf(setup, { departmentId: id, positionId: undefined, own: {} }),
        ),
      },
    })),
  ];
}

const DRIVER: PressWho = { root: false, permissions: {}, employeeId: 'drv' };
type World = Map<string, { kind: string; record: FlowRecord }>;
type Press1 = Parameters<typeof run>[3][number];

/** A walk of one order from a draft, one press at a time; each press is one row. */
function walker(kind: DemoKind, { config, presses }: Shop) {
  const people = peopleOf(kind, departmentsOf(kind));
  const world: World = new Map([
    [
      flowKey('order', 'o'),
      {
        kind: 'order',
        record: {
          id: 'o',
          state: 'draft',
          request: null,
          lines: [{ productId: 'p', quantity: 3 }],
        },
      },
    ],
  ]);
  const figures = { hand: 10, held: 0 };
  let notes = 0;
  const rows: Record<string, string[]> = {};
  let row = 0;
  const order = () => world.get(flowKey('order', 'o'))!.record;
  const noteNow = () =>
    notes === 0 ? undefined : world.get(flowKey('request', `n${notes}`))?.record;
  const wordOf = (of: 'order' | 'request', status: string) =>
    statusWord(config, of, status, 'vi') ?? status;
  const says = (of: 'order' | 'request', record: FlowRecord) =>
    wordOf(of, statusOf(FLOW_KINDS, config, of, record));

  const orderButtons = (who: PressWho) => {
    const at = order();
    const one = at as unknown as Order;
    const may = (press: Press) => mayPress(presses, config, who, press, at);
    const out: [string, boolean][] = [
      ['confirm', one.state === 'draft' && may({ press: 'confirm', given: false })],
      [
        'give',
        one.state === 'confirmed' &&
          one.request === null &&
          one.outside === undefined &&
          may({ press: 'send' }),
      ],
      ...movesFrom(config, 'order', at, who, 'vi', presses).map(({ key }): [string, boolean] => [
        `>${wordOf('order', key)}`,
        true,
      ]),
      ['reopen', mayReopen(one) && may({ press: 'reopen' })],
      ['counter', mayGoOutside(one) && may({ press: 'outside', how: 'counter' })],
      ['carrier', mayGoOutside(one) && may({ press: 'outside', how: 'carrier' })],
      ['outside done', awaitsOutside(one) && may({ press: 'outsideDone' })],
      ['office delivered', awaitsOffice(one) && may({ press: 'delivered' })],
      [
        'cancel',
        FLOW_KINDS.order.buttons.cancel.from.includes(one.state) && may({ press: 'cancel' }),
      ],
    ];
    return out.flatMap(([name, drawn]) => (drawn ? [name] : []));
  };
  const noteButtons = (who: PressWho) => {
    const note = noteNow();
    if (!note) return [];
    const waiting = note.state === 'waiting';
    const moves = movesFrom(config, 'request', note, who, 'vi', presses).map(
      ({ key }) => `>${wordOf('request', key)}`,
    );
    return [
      ...moves,
      ...(waiting && mayPress(presses, config, who, { press: 'cancelNote' }, note)
        ? ['cancel']
        : []),
    ];
  };

  const note = (label: string) => {
    const record = noteNow();
    row += 1;
    rows[`${String(row).padStart(2, '0')} ${label}`] = [
      `order: ${says('order', order())}`,
      `note: ${record ? says('request', record) : '-'}`,
      `stock: ${figures.hand}/${figures.held}`,
      ...people.map(
        ({ name, who }) =>
          `${name}: ${orderButtons(who).join(', ')} | ${noteButtons(who).join(', ')}`,
      ),
      `driver: ${movesFrom(
        config,
        'request',
        record ?? { id: '-', state: 'cancelled' },
        DRIVER,
        'vi',
        presses,
      )
        .filter(() => record)
        .map(({ key }) => `>${wordOf('request', key)}`)
        .join(', ')}`,
    ];
  };

  const press = (label: string, one: Press1) => {
    const result = run(FLOW_KINDS, config, world, [one]);
    if ('refused' in result) {
      throw new Error(`${kind.key} ${label}: ${result.refused.reason} at ${result.refused.at}`);
    }
    for (const { kind: of, record } of result.writes) {
      world.set(flowKey(of, record.id), { kind: of, record });
    }
    for (const { items } of result.goods) {
      for (const { hand, held } of items) {
        figures.hand += hand / 1000;
        figures.held += held / 1000;
      }
    }
    note(label);
  };

  const path = [...statusStages(FLOW_KINDS, config, 'order')]
    .filter(([, stage]) => stage === 'confirmed')
    .map(([key]) => key);
  const owner = people[0].who;
  /** The order's own steps pressed one after another, `count` of them, forward or back. */
  const own = (count: number, back = false) => {
    for (let done = 0; done < count; done += 1) {
      const at = path.indexOf(statusOf(FLOW_KINDS, config, 'order', order()));
      const next = movesFrom(config, 'order', order(), owner, 'vi', presses)
        .map(({ key }) => key)
        .find((key) => (back ? path.indexOf(key) === at - 1 : path.indexOf(key) === at + 1));
      if (next === undefined) note(back ? 'no step back' : 'no next step');
      else press(back ? 'step back' : 'next step', { kind: 'order', id: 'o', move: next });
    }
  };
  const give = (quantity?: number) => {
    const before = order();
    const { dropped: _dropped, ...rest } = before;
    const from =
      before.state === 'draft' ? 'confirmed' : statusOf(FLOW_KINDS, config, 'order', before);
    const given = givenAt(config);
    notes += 1;
    const id = `n${notes}`;
    const rest3 = splitRest(before as unknown as Order).onTheWay;
    const lines = quantity === undefined ? rest3 : [{ productId: 'p', quantity }];
    press('give', {
      kind: 'order',
      id: 'o',
      button: 'send',
      next: {
        ...rest,
        request: {
          id,
          day: '2026-12-01',
          ...(from === 'confirmed' ? {} : { from }),
          ...(quantity === undefined ? {} : { part: lines }),
          ...(given === undefined ? {} : { landed: true }),
        },
      },
      made: [
        {
          kind: 'request',
          record: {
            id,
            number: id,
            state: 'waiting',
            order: { id: 'o' },
            day: '2026-12-01',
            lines,
            driver: { id: 'drv' },
          },
        },
      ],
      ...(given === undefined ? {} : { status: given }),
    });
  };
  /** The driver's own move of the note, forward or back; a note with no such step stays. */
  const move = (back = false) => {
    const next = movesFrom(config, 'request', noteNow()!, DRIVER, 'vi', presses)[0]?.key;
    if (next === undefined) note(back ? 'no note back' : 'no leaving press');
    else press(back ? 'note back' : 'leaves', { kind: 'request', id: `n${notes}`, move: next });
  };
  return {
    rows,
    confirm: () =>
      press('confirm', {
        kind: 'order',
        id: 'o',
        button: 'confirm',
        next: { ...order(), request: null },
      }),
    own,
    give,
    leave: () => move(),
    noteBack: () => move(true),
    deliver: () =>
      press('delivered', { kind: 'request', id: `n${notes}`, button: 'deliver', next: noteNow()! }),
    cancelNote: () =>
      press('note cancelled', {
        kind: 'request',
        id: `n${notes}`,
        button: 'cancel',
        next: noteNow()!,
      }),
    cancel: () =>
      press('order cancelled', {
        kind: 'order',
        id: 'o',
        button: 'cancel',
        next: { ...order(), request: null },
      }),
    outside: (how: 'counter' | 'carrier') => {
      const sent = outsideSentAt(config);
      press(
        how,
        how === 'counter'
          ? { kind: 'order', id: 'o', button: 'fulfil', next: { ...order(), outside: { how } } }
          : {
              kind: 'order',
              id: 'o',
              button: 'send',
              next: { ...order(), outside: { how } },
              ...(sent === undefined ? {} : { status: sent }),
            },
      );
    },
    outsideDone: () =>
      press('outside done', { kind: 'order', id: 'o', button: 'fulfil', next: order() }),
  };
}

type Walk = ReturnType<typeof walker>;

/** The stories, each from a fresh draft; `steps` is how many steps of its own the shop's order takes
 * before it is prepared. */
const STORIES: Record<string, (walk: Walk, steps: number) => void> = {
  'straight through': (w, steps) => {
    w.confirm();
    w.own(steps);
    w.give();
    w.leave();
    w.deliver();
  },
  'given early': (w, steps) => {
    w.confirm();
    w.give();
    w.own(steps);
    w.leave();
    w.deliver();
  },
  'a part delivered': (w, steps) => {
    w.confirm();
    w.own(steps);
    w.give(2);
    w.leave();
    w.deliver();
    w.give();
    w.leave();
    w.deliver();
  },
  'note cancelled before leaving': (w, steps) => {
    w.confirm();
    w.own(steps);
    w.give();
    w.cancelNote();
  },
  'note cancelled, never prepared': (w) => {
    w.confirm();
    w.give();
    w.cancelNote();
  },
  'prepared while the note waits, then cancelled': (w, steps) => {
    w.confirm();
    w.give();
    w.own(steps);
    w.cancelNote();
  },
  'note cancelled after leaving': (w, steps) => {
    w.confirm();
    w.own(steps);
    w.give();
    w.leave();
    w.cancelNote();
  },
  'order cancelled': (w, steps) => {
    w.confirm();
    w.own(steps);
    w.give();
    w.leave();
    w.cancel();
  },
  'a carrier': (w, steps) => {
    w.confirm();
    w.own(steps);
    w.outside('carrier');
    w.outsideDone();
  },
  'at the counter': (w, steps) => {
    w.confirm();
    w.own(steps);
    w.outside('counter');
  },
  'a step back': (w, steps) => {
    w.confirm();
    w.own(steps);
    w.own(1, true);
    w.own(1);
    w.give();
    w.leave();
    w.noteBack();
  },
};

/** How many steps of its own each kind's order takes before it is prepared. */
const OWN_STEPS: Record<string, number> = { demo: 2 };

/** Every row of every story of every kind, keyed `kind / story / number and press`. */
function tableOf(shopOf: (kind: DemoKind, departments: Departments) => Shop) {
  return Object.fromEntries(
    // the kinds the table was made of: a kind made since has no day before the line to be held to
    DEMO_KINDS.filter(({ key }) =>
      Object.keys(TODAY).some((row) => row.startsWith(`${key} /`)),
    ).flatMap((kind) => {
      const shop = shopOf(kind, departmentsOf(kind));
      return Object.entries(STORIES).flatMap(([story, tell]) => {
        const walk = walker(kind, shop);
        tell(walk, OWN_STEPS[kind.key] ?? 1);
        return Object.entries(walk.rows).map(([at, row]) => [
          `${kind.key} / ${story} / ${at}`,
          row,
        ]);
      });
    }),
  ) as Record<string, string[]>;
}

/** A row by `kind / story / number`, its press the first line: a press the line says otherwise is a moved
 * line like any other. */
const numbered = (table: Record<string, string[]>) =>
  Object.fromEntries(
    Object.entries(table).map(([key, row]) => {
      const at = key.lastIndexOf(' / ');
      const [number, ...label] = key.slice(at + 3).split(' ');
      return [`${key.slice(0, at)} / ${number}`, [`press: ${label.join(' ')}`, ...row]];
    }),
  );

/** The table as it stood on the four kinds' configs, before a shop's steps were one line: made then and
 * never written again. */
const before = numbered(TODAY);
/** Every line of that table the one line moves, under the difference of the plan that moves it: by the
 * difference's name, the row, the line as it was and as it is. */
//
// "No step of its own once the order takes a delivery step's name" (flowers, hardware): while the note waits or
// has left and the order reads "Đang giao", today's buttons back to its own steps are gone. It is the plan's
// "Built so" item 3 (one step back until the goods leave or the order takes a delivery step's name) and its
// row on steps pressed in any order, confirmed so by the session on 2026-12-25.
const moved = MOVED as unknown as Record<string, Record<string, [string, string][]>>;

/** The table as it was, with exactly the named differences written over it. */
function expected() {
  const table = structuredClone(before);
  for (const [name, rows] of Object.entries(moved)) {
    for (const [key, lines] of Object.entries(rows)) {
      for (const [was, is] of lines) {
        const at = table[key].indexOf(was);
        expect(at, `${name}: ${key}: ${was}`).toBeGreaterThanOrEqual(0);
        table[key][at] = is;
      }
    }
  }
  return table;
}

describe('what a shop sees, its steps one line', () => {
  it('story by story as it was, but for the named differences', () => {
    const table = tableOf((kind, departments) => ({
      config: flowOfLine(kind.flow?.line ?? DEFAULT_LINE),
      presses: kind.flow ? demoSteps(kind.flow, departments).presses : {},
    }));
    expect(numbered(table)).toEqual(expected());
  });
});
