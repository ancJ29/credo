import { flowOfLine, type Line, type OrderDoc } from '@credo/shared';
import { DEMO_EMPLOYEES, DEMO_ORDERS } from '@credo/shared/demo';
import { DEMO_KINDS } from '@credo/shared/demo-kinds';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { openApp, saves, type Spied } from '../../tests/open';
import { changeOrders } from '../../tests/orders';
import { unhurried } from '../../tests/taps';
import { SLOW } from '../../tests/wait';
import { atWidth, hideByWidthNow } from '../../tests/width';
import { type Api, ApiError } from '../api';
import type { DeviceStore } from '../device';
import { DICTIONARIES } from '../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
beforeEach(unhurried);
beforeEach(hideByWidthNow);

const ordinary = (one: (typeof DEMO_ORDERS)[number]) =>
  one.outside === undefined && one.dropped === undefined && one.delivered === undefined;
const draft = DEMO_ORDERS.find((one) => one.state === 'draft')!;
const unsent = DEMO_ORDERS.find(
  (one) => one.state === 'confirmed' && one.request === null && ordinary(one),
)!;
const given = DEMO_ORDERS.find(
  (one) => one.state === 'confirmed' && one.request !== null && ordinary(one),
)!;
const fulfilled = DEMO_ORDERS.find((one) => one.state === 'fulfilled')!;
const cancelled = DEMO_ORDERS.find((one) => one.state === 'cancelled')!;

/** The steps an order may stand at under a line: credo's, and the line's own of a confirmed order. */
function stepsOf(line: Line | undefined) {
  const own = line
    ? flowOfLine(line)
        .kinds.order.statuses.filter(({ stage, key }) => stage === 'confirmed' && key !== stage)
        .map(({ key }) => key)
    : [];
  return [
    { order: draft },
    { order: unsent },
    ...own.map((status) => ({ order: unsent, status })),
    { order: given },
    { order: fulfilled },
    { order: cancelled },
  ];
}
type At = ReturnType<typeof stepsOf>[number];

const OFFICE = 'EMP-0001';
const LAN = DEMO_EMPLOYEES.find(({ code }) => code === OFFICE)!;

function open(
  { order, status }: At & { status?: string },
  line: Line | undefined,
  as?: string,
  more?: (spied: Spied, original: Api, device: DeviceStore) => void,
) {
  return openApp(`/orders/${order.id}`, {
    ...(as === undefined ? {} : { as }),
    language: 'vi',
    override: (spied, original, device) => {
      if (line) saves(line)(spied, original, device);
      if (status !== undefined)
        changeOrders(spied, original, (doc: OrderDoc) =>
          doc.record.id === order.id ? { ...doc, record: { ...doc.record, status } } : doc,
        );
      more?.(spied, original, device);
    },
  });
}

/** A person who drives and may read orders: the office's own, carrying the given order's note. */
const drives = (spied: Spied, original: Api) => {
  spied.me.mockImplementation(async () => {
    const read = await original.me();
    return {
      user: {
        ...read.user,
        permissions: { ...read.user.permissions, 'deliveries.canDeliver': true as const },
      },
    };
  });
  changeOrders(spied, original, (doc: OrderDoc) =>
    doc.record.id === given.id && doc.record.request
      ? ({
          ...doc,
          record: {
            ...doc.record,
            request: { ...doc.record.request, driver: { id: LAN.id, name: LAN.name } },
          },
        } as OrderDoc)
      : doc,
  );
};

/** The order's page, drawn: its number and its badge. */
const heading = async () => {
  await screen.findByRole('heading', { level: 2 }, SLOW);
  await waitFor(() => expect(document.querySelector('[data-status]')).not.toBeNull(), SLOW);
};
const textsOf = (nodes: Iterable<Element>) => [...nodes].map((one) => one.textContent ?? '');

/** The acts of the "⋯" menu, opened and closed; none where there is no menu. */
async function inMenu() {
  const more = screen.queryByRole('button', { name: words.person.moreActs });
  if (!more) return [];
  await user.click(more);
  const menu = await waitFor(() => {
    const found = screen.queryByRole('dialog') ?? screen.queryByRole('menu');
    expect(found).not.toBeNull();
    return found!;
  });
  const acts = textsOf(
    [...menu.querySelectorAll('button, a, [role=menuitem]')].filter(
      (one) => one.getAttribute('aria-label') !== words.parts.close,
    ),
  );
  await user.keyboard('{Escape}');
  return acts;
}

/** Every press on the order, as the head's row from 768 holds them. */
async function fromTablet() {
  const row = textsOf(
    document.querySelectorAll(
      '[data-act="press"] button, [data-act="press"] a, [data-act="take"] button',
    ),
  );
  return [...row, ...(await inMenu())];
}

/** Every press on the order, as a phone holds them: the foot's, "⋯"'s and the red press. */
async function onPhone() {
  const foot = screen.queryByRole('group', { name: words.orders.statusMoves });
  return [
    ...textsOf(foot?.querySelectorAll('button, a') ?? []),
    ...textsOf(document.querySelectorAll('[data-last-press] button')),
    ...(await inMenu()),
  ];
}

const LINES: [string, Line | undefined][] = [
  ['credo’s own', undefined],
  ...DEMO_KINDS.flatMap(({ key, flow }): [string, Line][] => (flow ? [[key, flow.line]] : [])),
];

describe.each(LINES)('an order’s presses under the line of %s', (_name, line) => {
  it.each([
    ['the owner', undefined],
    ['the office', OFFICE],
    ['a driver', 'driver'],
  ])(
    'are the same on a phone as from 768, each once, for %s',
    async (_who, as) => {
      for (const at of stepsOf(line)) {
        atWidth('rows');
        open(at, line, as === 'driver' ? OFFICE : as, as === 'driver' ? drives : undefined);
        await heading();
        expect(screen.queryByTestId('record-top')).toBeNull();
        expect(screen.queryByTestId('page-foot')).toBeNull();
        // a draft's edit is open from 768 and a press of a phone's "⋯"
        const wide = (await fromTablet()).sort();
        cleanup();

        atWidth('phone');
        open(at, line, as === 'driver' ? OFFICE : as, as === 'driver' ? drives : undefined);
        await heading();
        const phone = (await onPhone())
          .filter((one) => !(at.order === draft && one === words.orders.correct))
          // the history is a tab from 768 and the last act of a phone's "⋯"
          .filter((one) => one !== words.history.title)
          .sort();
        const label = `${at.order.state} ${'status' in at ? at.status : ''}`;
        expect(phone, label).toEqual(wide);
        cleanup();
      }
    },
    // every step of a line, drawn twice
    120_000,
  );
});

describe('an order’s foot', () => {
  const VIEWER = {
    user: { name: 'Xem', root: false, permissions: { 'orders.canView': true as const } },
  };

  it('is not drawn for a person with no press', async () => {
    atWidth('phone');
    open({ order: unsent }, undefined, OFFICE, (spied) => spied.me.mockResolvedValue(VIEWER));
    await heading();

    expect(screen.queryByTestId('page-foot')).toBeNull();
  });

  const line = LINES.find(([name]) => name === 'sportswear')![1]!;
  const press = async (name: string) =>
    user.click(
      within(await screen.findByRole('group', { name: words.orders.statusMoves })).getByRole(
        'button',
        { name },
      ),
    );

  it('says over its presses what a press was refused with', async () => {
    atWidth('phone');
    open({ order: unsent }, line, undefined, (spied) =>
      spied.moveOrderStatus.mockRejectedValue(new ApiError(503)),
    );
    await press('Chờ hàng');

    const foot = within(screen.getByTestId('page-foot'));
    expect(await foot.findByText(words.orders.statusMoveFailed)).toBeTruthy();
  });

  it('is gone with the last press and the refusal still said, under the head', async () => {
    atWidth('phone');
    const { api } = open({ order: unsent }, line, OFFICE);
    await press('Chờ hàng');
    await waitFor(() => expect(api.moveOrderStatus).toHaveBeenCalledOnce());
    // the same person, her right to move an order gone meanwhile
    const held = await api.me();
    api.me.mockResolvedValue({
      user: { ...held.user, permissions: { 'orders.canView': true } },
    });
    api.moveOrderStatus.mockRejectedValue(new ApiError(403));
    await press('Có hàng');

    await waitFor(() => expect(screen.queryByTestId('page-foot')).toBeNull());
    expect(screen.getByRole('alert').textContent).toContain(words.orders.statusMoveForbidden);
  });

  it('holds no window and no sheet inside it', async () => {
    atWidth('phone');
    open({ order: unsent }, undefined);
    await heading();
    await press(words.orders.sendAgain);

    const dialog = await screen.findByRole('dialog');
    expect(screen.getByTestId('page-foot').contains(dialog)).toBe(false);
  });
});
