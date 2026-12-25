import { flowOfLine, layersOf, type Order, resolvePermissions } from '@credo/shared';
import { demoId } from '@credo/shared/demo';
import { DEMO_KINDS, type DemoKind, demoSteps } from '@credo/shared/demo-kinds';
import { describe, expect, it } from 'vitest';
import type { CopyData } from './copies';
import { awaitsReader } from './presses';

// Which orders of a kind of shop each department finds under "Cần bạn xử lý", and whose "đã sửa" mark it
// reads away. The tables were first written while the kinds said whose turn it is; the lists changed them
// where the delivery is its driver's, and for the hardware shop's limited steps.

/** The company a seed makes of a kind, its staff one person a department. */
function company(kind: DemoKind) {
  const departments = kind.staff.departments.map((unit, at) => ({
    ...unit,
    id: demoId(at + 1),
    colourSlot: at + 1,
  }));
  const { line, presses } = demoSteps(kind.flow!, departments);
  const config = flowOfLine(line);
  const staff = {
    setup: { departments, positions: [], base: kind.staff.base },
    people: departments.map((unit, at) => ({
      employee: {
        id: demoId(100 + at),
        name: unit.name,
        archived: false,
        department: { id: unit.id, name: unit.name },
      },
    })),
  } as unknown as CopyData['staff'];
  return { departments, config, presses, staff, onTheWay: line.left?.order ? 'left' : 'given' };
}

/** Whether the order waits on this department, and whether it reads the order's mark away. */
function read(
  { departments, config, presses, staff }: ReturnType<typeof company>,
  department: string | undefined,
  order: Order,
) {
  const who = departments.find(({ id }) => id === department);
  const named = awaitsReader(
    presses,
    config,
    {
      root: who === undefined,
      permissions: resolvePermissions(
        layersOf(staff.setup, { departmentId: department, positionId: undefined, own: {} }),
      ),
      employeeId: who === undefined ? 'own' : 'p',
      department,
    },
    staff,
    order,
  );
  return { counted: named === true, reads: named ?? true };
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
          const { counted, reads } = read(
            made,
            department,
            (order as { status?: string }).status === 'on-the-way'
              ? ({ ...order, status: made.onTheWay } as unknown as Order)
              : (order as Order),
          );
          return `  ${at}: ${counted ? 'waits' : '-'}, ${reads ? 'reads' : '-'}`;
        }),
      ].join('\n'),
    );
    expect(table.join('\n')).toMatchSnapshot();
  });
});
