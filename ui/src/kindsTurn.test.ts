import {
  FLOW_KINDS,
  type FlowConfig,
  hueOfSlot,
  isTurnOf,
  type Order,
  statusOf,
  statusTurn,
} from '@credo/shared';
import { demoId } from '@credo/shared/demo';
import { DEMO_KINDS, type DemoKind } from '@credo/shared/demo-kinds';
import { describe, expect, it } from 'vitest';

// Which orders of a kind of shop each department finds under "Cần bạn xử lý", and whose "đã sửa" mark it
// reads away: written while the kinds said whose turn it is, so that saying it by lists changes no more
// than the table shows.

/** The company a seed makes of a kind. */
function company(kind: DemoKind) {
  const departments = kind.staff.departments.map((unit, at) => ({
    ...unit,
    id: demoId(at + 1),
    colourSlot: at + 1,
  }));
  const flow = kind.flow!;
  const config: FlowConfig = {
    ...flow.config,
    kinds: Object.fromEntries(
      Object.entries(flow.config.kinds).map(([name, one]) => [
        name,
        {
          ...one,
          statuses: one.statuses.map((status) => {
            const unit = departments.find((one) => one.name === flow.turns[`${name}/${status.key}`]);
            return unit === undefined
              ? status
              : { ...status, turn: unit.id, colour: hueOfSlot(unit.colourSlot) };
          }),
        },
      ]),
    ),
  };
  return { departments, config };
}

/** Whether the order waits on this department, and whether it reads the order's mark away. */
function read(
  { config }: ReturnType<typeof company>,
  department: string | undefined,
  order: Order,
) {
  const note = order.request === null ? null : ({ state: 'waiting' } as never);
  const counted = isTurnOf(config, department, order, note);
  const set = statusTurn(config, 'order', statusOf(FLOW_KINDS, config, 'order', order));
  return { counted, reads: set === undefined || counted };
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

const KINDS = DEMO_KINDS.filter((kind) => kind.flow !== null);

describe.each(KINDS)('the orders of the $key shop', (kind) => {
  const made = company(kind);

  it('that wait on each department, and whose mark it reads away', () => {
    const who = [
      { name: 'owner', department: undefined },
      ...made.departments.map(({ id, name }) => ({ name, department: id })),
    ];
    const table = who.map(({ name, department }) =>
      [
        name,
        ...ORDERS.map(([at, order]) => {
          const { counted, reads } = read(made, department, order as Order);
          return `  ${at}: ${counted ? 'waits' : '-'}, ${reads ? 'reads' : '-'}`;
        }),
      ].join('\n'),
    );
    expect(table.join('\n')).toMatchSnapshot();
  });
});
