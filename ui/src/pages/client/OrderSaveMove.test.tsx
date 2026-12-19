import { DEFAULT_FLOW, type FlowConfig } from '@credo/shared';
import { DEMO_CUSTOMERS, DEMO_PRODUCTS } from '@credo/shared/demo';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { choose, named } from '../../../tests/choose';
import { openApp, type Spied } from '../../../tests/open';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { type Api, ApiError, type OrderResult } from '../../api';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const LAN = 'EMP-0001';

beforeEach(hideByWidthNow);

/** The new order filled in as far as it may be saved: a customer and one product. */
const filled = async () => {
  await screen.findByRole('heading', { level: 2, name: words.orders.newTitle });
  await choose(
    user,
    await screen.findByRole('combobox', { name: new RegExp(`^${words.orders.customer}`) }),
    named(DEMO_CUSTOMERS[0].name),
  );
  await choose(
    user,
    screen.getByLabelText(new RegExp(`^${words.orders.product}`), { selector: 'input' }),
    named(DEMO_PRODUCTS[0].name),
  );
  await user.click(screen.getByRole('button', { name: words.orders.addLine }));
};
const savedNotMoved = () => screen.findByText(new RegExp(words.orders.savedNotMoved));
/** A company whose draft has a plain move to its next step: the page offers “Lưu” beside “Lưu nháp” (the default flow's draft has none, its confirm being a press). */
const draftMoves = (flow: FlowConfig): FlowConfig => ({
  ...flow,
  kinds: {
    ...flow.kinds,
    order: {
      ...flow.kinds['order'],
      moves: [...flow.kinds['order'].moves, ['draft', 'confirmed']],
    },
  },
});
const company = (then?: (spied: Spied) => void) => (spied: Spied, original: Api) => {
  spied.listFieldsCopy.mockImplementation(async (version) => {
    const read = await original.listFieldsCopy(version);
    return read.changed
      ? { ...read, data: { ...read.data, flow: draftMoves(read.data.flow ?? DEFAULT_FLOW) } }
      : read;
  });
  then?.(spied);
};

describe('a new order saved in one press, “Lưu”, and in two, “Lưu nháp”', () => {
  it('“Lưu” saves the draft and moves it at once to the step the page’s main press takes; “Lưu nháp” only saves', async () => {
    atWidth('wide');
    const moved = openApp('/orders/new', {
      as: LAN,
      language: 'vi',
      override: company((spied) =>
        spied.moveOrderStatus.mockImplementation(async () => {
          // the draft just made, as the move's answer
          return await (spied.createOrder.mock.results[0].value as Promise<OrderResult>);
        }),
      ),
    });
    await filled();

    await user.click(await screen.findByRole('button', { name: words.orders.saveOrder }));

    await waitFor(() => expect(moved.api.moveOrderStatus).toHaveBeenCalledOnce());
    expect(moved.api.createOrder).toHaveBeenCalledOnce();
    const [, request] = moved.api.moveOrderStatus.mock.lastCall!;
    expect([typeof request.version, request.status]).toEqual(['string', 'confirmed']);
    expect(screen.queryByText(new RegExp(words.orders.savedNotMoved))).toBeNull();
    document.body.innerHTML = '';

    const drafted = openApp('/orders/new', { as: LAN, language: 'vi', override: company() });
    await filled();
    await user.click(await screen.findByRole('button', { name: words.orders.saveDraft }));
    await waitFor(() => expect(drafted.api.createOrder).toHaveBeenCalledOnce());
    expect(drafted.api.moveOrderStatus).not.toHaveBeenCalled();
  });

  it('keeps the saved draft and says the move did not take: refused where the order moved under it, not allowed, or not done', async () => {
    atWidth('wide');
    const cases: [(spied: Spied) => void, string][] = [
      [
        (spied) => spied.moveOrderStatus.mockResolvedValue({ kind: 'conflict' } as never),
        words.orders.statusMoveRefused,
      ],
      [
        (spied) => spied.moveOrderStatus.mockRejectedValue(new ApiError(400, true, null, 'flow:x')),
        words.orders.statusMoveRefused,
      ],
      [
        (spied) => spied.moveOrderStatus.mockRejectedValue(new ApiError(403)),
        words.orders.statusMoveForbidden,
      ],
      [
        (spied) => spied.moveOrderStatus.mockRejectedValue(new ApiError(503)),
        words.orders.statusMoveFailed,
      ],
    ];
    for (const [move, said] of cases) {
      const drawn = openApp('/orders/new', { as: LAN, language: 'vi', override: company(move) });
      await filled();

      await user.click(await screen.findByRole('button', { name: words.orders.saveOrder }));

      expect(await savedNotMoved()).toBeTruthy();
      expect(await screen.findByText(new RegExp(said))).toBeTruthy();
      expect(drawn.api.createOrder).toHaveBeenCalledOnce();
      document.body.innerHTML = '';
    }
  });

  it('a new order made urgent with its switch is created with the flag, and one not made so has none', async () => {
    atWidth('wide');
    const urgent = openApp('/orders/new', { as: LAN, language: 'vi', override: company() });
    await filled();
    await user.click(await screen.findByRole('switch', { name: words.orders.urgentSwitch }));
    await user.click(await screen.findByRole('button', { name: words.orders.saveDraft }));
    await waitFor(() => expect(urgent.api.createOrder).toHaveBeenCalledOnce());
    expect(urgent.api.createOrder.mock.calls[0]?.[0].urgent).toBe(true);
    document.body.innerHTML = '';

    const plain = openApp('/orders/new', { as: LAN, language: 'vi', override: company() });
    await filled();
    await user.click(await screen.findByRole('button', { name: words.orders.saveDraft }));
    await waitFor(() => expect(plain.api.createOrder).toHaveBeenCalledOnce());
    expect(plain.api.createOrder.mock.calls[0]?.[0].urgent).toBeUndefined();
  });
});
