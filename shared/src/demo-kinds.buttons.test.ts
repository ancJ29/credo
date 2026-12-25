import { describe, expect, it } from 'vitest';
import {
  awaitsOffice,
  awaitsOutside,
  FLOW_KINDS,
  type FlowRecord,
  layersOf,
  mayGoOutside,
  mayPress,
  mayReopen,
  movesFrom,
  type Order,
  type Press,
  resolvePermissions,
  statusAct,
  statusColour,
  statusStages,
  statusWord,
} from './index';
import { demoId } from './demo';
import { flowOfLine } from './line';
import { DEMO_KINDS, type DemoKind, demoSteps } from './demo-kinds';

// What each person of a kind of shop is drawn and allowed on an order and on a delivery note, at every
// step, and the words and colours of the steps. The tables were first written while the kinds said whose
// turn it is; saying it by lists changed them for the hardware shop's limited steps alone.

/** The company a seed makes of a kind: its departments with ids, its steps, and who presses each. */
function company(kind: DemoKind) {
  const departments = kind.staff.departments.map((unit, at) => ({
    ...unit,
    id: demoId(at + 1),
    colourSlot: at + 1,
  }));
  const setup = { departments, positions: [], base: kind.staff.base };
  const { line, presses } = demoSteps(kind.flow!, departments);
  const config = flowOfLine(line);
  return { setup, config, presses, onTheWay: line.left?.order ? 'left' : 'given' };
}
type Company = ReturnType<typeof company>;

/** One of each department and position the kind's people hold, and the owner. */
function persons(kind: DemoKind, { setup }: Company) {
  const held = new Map(
    kind.staff.people
      .filter((one) => !one.archived)
      .map((one) => [`${one.department ?? '-'} ${one.position ?? '-'}`, one]),
  );
  return [
    { name: 'owner', who: { root: true, permissions: {}, employeeId: 'own' } },
    ...[...held].map(([name, one]) => {
      const unit = setup.departments.find((unit) => unit.name === one.department);
      const position = kind.staff.positions.find((unit) => unit.name === one.position);
      const permissions = resolvePermissions(
        layersOf(
          {
            ...setup,
            positions: position ? [{ ...position, id: demoId(99) }] : [],
          },
          { departmentId: unit?.id, positionId: position ? demoId(99) : undefined, own: {} },
        ),
      );
      return {
        name,
        who: { root: false, permissions, employeeId: 'p', department: unit?.id },
      };
    }),
  ];
}

const link = { id: 'note', day: '2026-01-01' };
const confirmed = (status: string, more: object = {}) => ({
  state: 'confirmed',
  ...(status === 'confirmed' ? {} : { status }),
  request: null,
  ...more,
});
const ORDERS: [string, object][] = [
  ['draft', { state: 'draft', request: null }],
  ...['confirmed', 'prepared', 'on-the-way'].flatMap((status): [string, object][] => [
    [status, confirmed(status)],
    [`${status}, given`, confirmed(status, { request: link })],
    [`${status}, with a carrier`, confirmed(status, { outside: { how: 'carrier' } })],
  ]),
  ['fulfilled', { state: 'fulfilled', request: null }],
  ['cancelled', { state: 'cancelled', request: null }],
];
/** A record as the shop's line keys it: the rows keep their names, the steps "on its way" and "picked up"
 * being the line's own delivery steps. */
const keyed = (record: object, { onTheWay }: Company) => {
  const { status } = record as { status?: string };
  if (status === 'on-the-way') return { ...record, status: onTheWay };
  return status === 'picked-up' ? { ...record, status: 'left' } : record;
};
const NOTES: [string, object][] = ['waiting', 'picked-up', 'delivered', 'cancelled'].map(
  (at): [string, object] => [
    at,
    {
      state: at === 'picked-up' ? 'waiting' : at,
      ...(at === 'picked-up' ? { status: at } : {}),
      driver: { id: 'other' },
    },
  ],
);

type Who = ReturnType<typeof persons>[number]['who'];

/** The buttons of an order's page, by the conditions the page draws each on. */
function orderButtons({ config, presses }: Company, who: Who, record: object): string[] {
  const order = record as unknown as Order;
  const at = record as FlowRecord;
  const may = (press: Press) => mayPress(presses, config, who, press, at);
  const out: [string, boolean][] = [
    ['confirm', order.state === 'draft' && may({ press: 'confirm', given: false })],
    [
      'give',
      order.state === 'confirmed' &&
        order.request === null &&
        order.outside === undefined &&
        may({ press: 'send' }),
    ],
    ...movesFrom(config, 'order', at, who, 'vi', presses).map(({ key }): [string, boolean] => [
      `to ${key}`,
      true,
    ]),
    ['reopen', mayReopen(order) && may({ press: 'reopen' })],
    ['counter', mayGoOutside(order) && may({ press: 'outside', how: 'counter' })],
    ['carrier', mayGoOutside(order) && may({ press: 'outside', how: 'carrier' })],
    ['outside done', awaitsOutside(order) && may({ press: 'outsideDone' })],
    ['office delivered', awaitsOffice(order) && may({ press: 'delivered' })],
    [
      'cancel',
      FLOW_KINDS.order.buttons.cancel.from.includes(order.state) && may({ press: 'cancel' }),
    ],
  ];
  return out.flatMap(([name, drawn]) => (drawn ? [name] : []));
}

/** The buttons of a delivery note's page for who is not its driver (the driver's own ask no list). */
function noteButtons({ config, presses }: Company, who: Who, record: object): string[] {
  const at = record as FlowRecord;
  const waiting = (record as { state: string }).state === 'waiting';
  return [
    ...movesFrom(config, 'request', at, who, 'vi', presses).map(({ key }) => `to ${key}`),
    ...(waiting && mayPress(presses, config, who, { press: 'cancelNote' }, at) ? ['cancel'] : []),
  ];
}

const KINDS = DEMO_KINDS.filter((kind) => kind.flow !== null);

describe.each(KINDS)('what a person of the $key shop is drawn', (kind) => {
  const made = company(kind);

  it('on an order and on a note at every step', () => {
    const table = persons(kind, made).map(({ name, who }) => {
      const sees = (right: 'orders.canView' | 'deliveries.canView') =>
        who.root || resolvedHas(who, right);
      return [
        name,
        ...(sees('orders.canView')
          ? ORDERS.map(
              ([at, order]) => `  ${at}: ${orderButtons(made, who, keyed(order, made)).join(', ')}`,
            )
          : ['  sees no order']),
        ...(sees('deliveries.canView')
          ? NOTES.map(
              ([at, note]) =>
                `  note ${at}: ${noteButtons(made, who, keyed(note, made)).join(', ')}`,
            )
          : ['  sees no note']),
      ].join('\n');
    });
    expect(table.join('\n')).toMatchSnapshot();
  });

  it('and the word, the colour and the button’s word of every step', () => {
    const table = Object.keys(FLOW_KINDS).flatMap((of) =>
      [...statusStages(FLOW_KINDS, made.config, of).keys()].map((status) =>
        [
          of,
          status,
          statusWord(made.config, of, status, 'vi') ?? '-',
          statusColour(made.config, of, status) ?? '-',
          statusAct(made.config, of, status, 'vi') ?? '-',
        ].join(' | '),
      ),
    );
    expect(table.join('\n')).toMatchSnapshot();
  });
});

function resolvedHas(who: Who, right: 'orders.canView' | 'deliveries.canView') {
  return (who.permissions as Record<string, boolean>)[right] === true;
}
