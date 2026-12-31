import { goneProduct } from '@credo/shared';
import { DEMO_CUSTOMERS, DEMO_PRODUCTS } from '@credo/shared/demo';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router';
import { beforeEach, describe, expect, it } from 'vitest';
import { choose, named } from '../../../tests/choose';
import { openApp, type Spied } from '../../../tests/open';
import { turns } from '../../../tests/turn';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { ApiError } from '../../api';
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
/** The title of an order's own page, whatever its number. */
const ordered = new RegExp(`^${words.orders.orderTitle.replace('{{number}}', 'DH-')}`);
/** What the address's state holds. */
function State() {
  return <output aria-label="state">{JSON.stringify(useLocation().state)}</output>;
}
const savedNotMoved = () => screen.findByText(new RegExp(words.orders.savedNotMoved));
describe('a new order saved in one press, “Lưu”, and in two, “Lưu nháp”', () => {
  it('“Lưu” saves the draft and makes the draft’s own confirm press at once, in the default flow where the company confirms first; “Lưu nháp” only saves', async () => {
    atWidth('wide');
    const confirmed = openApp('/orders/new', { as: LAN, language: 'vi' });
    await filled();

    await user.click(await screen.findByRole('button', { name: words.orders.saveOrder }));

    await waitFor(() => expect(confirmed.api.confirmOrder).toHaveBeenCalledOnce());
    // the order's own page is open: only then is the message's absence worth reading
    await screen.findByRole('heading', { level: 2, name: ordered });
    expect(confirmed.api.createOrder).toHaveBeenCalledOnce();
    // the press is the page's own confirm: the saved version alone, no move to a status
    const [, request] = confirmed.api.confirmOrder.mock.lastCall!;
    expect(Object.keys(request)).toEqual(['version']);
    expect(typeof request.version).toBe('string');
    expect(confirmed.api.moveOrderStatus).not.toHaveBeenCalled();
    expect(screen.queryByText(new RegExp(words.orders.savedNotMoved))).toBeNull();
    document.body.innerHTML = '';

    const drafted = openApp('/orders/new', { as: LAN, language: 'vi' });
    await filled();
    await user.click(await screen.findByRole('button', { name: words.orders.saveDraft }));
    await waitFor(() => expect(drafted.api.createOrder).toHaveBeenCalledOnce());
    expect(drafted.api.confirmOrder).not.toHaveBeenCalled();
  });

  it('keeps the saved draft and says the move did not take: refused where the order moved under it, not allowed, or not done', async () => {
    atWidth('wide');
    const cases: [(spied: Spied) => void, string][] = [
      [
        (spied) => spied.confirmOrder.mockResolvedValue({ kind: 'conflict' } as never),
        words.orders.statusMoveRefused,
      ],
      [
        (spied) => spied.confirmOrder.mockRejectedValue(new ApiError(400, true, null, 'flow:x')),
        words.orders.statusMoveRefused,
      ],
      [
        (spied) => spied.confirmOrder.mockRejectedValue(new ApiError(403)),
        words.orders.statusMoveForbidden,
      ],
      [
        (spied) => spied.confirmOrder.mockRejectedValue(new ApiError(503)),
        words.orders.statusMoveFailed,
      ],
    ];
    for (const [move, said] of cases) {
      const drawn = openApp('/orders/new', { as: LAN, language: 'vi', override: move });
      await filled();

      await user.click(await screen.findByRole('button', { name: words.orders.saveOrder }));

      expect(await savedNotMoved()).toBeTruthy();
      expect(await screen.findByText(new RegExp(said))).toBeTruthy();
      expect(drawn.api.createOrder).toHaveBeenCalledOnce();
      document.body.innerHTML = '';
    }
  });

  it('the message is taken once: gone from the address’s state, and gone from the page as the order leaves draft, the page not drawn anew', async () => {
    atWidth('wide');
    const drawn = openApp('/orders/new', {
      as: LAN,
      language: 'vi',
      beside: <State />,
      override: (spied) => spied.confirmOrder.mockRejectedValueOnce(new ApiError(503)),
    });
    await filled();
    await user.click(await screen.findByRole('button', { name: words.orders.saveOrder }));
    expect(await savedNotMoved()).toBeTruthy();
    // a reload of the entry reads this state, which no longer says it
    await waitFor(() => expect(screen.getByLabelText('state').textContent).toBe('{}'));
    expect(screen.getByText(new RegExp(words.orders.savedNotMoved))).toBeTruthy();
    const title = await screen.findByRole('heading', { level: 2, name: ordered });

    // the company's own word for the confirm
    await user.click(await screen.findByRole('button', { name: 'Chốt đơn' }));

    await waitFor(() =>
      expect(screen.queryByText(new RegExp(words.orders.savedNotMoved))).toBeNull(),
    );
    expect(drawn.api.confirmOrder).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('heading', { level: 2, name: ordered })).toBe(title);
  });

  it('a draft’s confirm refused because a product of it was deleted says which, and the order stays a draft', async () => {
    atWidth('wide');
    openApp('/orders/new', {
      as: LAN,
      language: 'vi',
      override: (spied) =>
        spied.confirmOrder
          .mockRejectedValueOnce(new ApiError(503))
          .mockRejectedValue(
            new ApiError(400, false, null, goneProduct(DEMO_PRODUCTS[0].id, 'VT-001')),
          ),
    });
    await filled();
    await user.click(await screen.findByRole('button', { name: words.orders.saveOrder }));
    expect(await savedNotMoved()).toBeTruthy();

    await user.click(await screen.findByRole('button', { name: 'Chốt đơn' }));

    const gone = words.orders.productGone.replace('{{code}}', 'VT-001');
    expect(await screen.findByText(new RegExp(gone))).toBeTruthy();
    expect(
      screen.getAllByText(words.orders.state.draft).some((one) => one.closest('[data-status]')),
    ).toBe(true);
  });

  it('a new order made urgent with its switch is created with the flag, and one not made so has none', async () => {
    atWidth('wide');
    const urgent = openApp('/orders/new', { as: LAN, language: 'vi' });
    await filled();
    await user.click(await screen.findByRole('switch', { name: words.orders.urgentSwitch }));
    await user.click(await screen.findByRole('button', { name: words.orders.saveDraft }));
    await waitFor(() => expect(urgent.api.createOrder).toHaveBeenCalledOnce());
    expect(urgent.api.createOrder.mock.calls[0]?.[0].urgent).toBe(true);
    document.body.innerHTML = '';

    const plain = openApp('/orders/new', { as: LAN, language: 'vi' });
    await filled();
    await user.click(await screen.findByRole('button', { name: words.orders.saveDraft }));
    await waitFor(() => expect(plain.api.createOrder).toHaveBeenCalledOnce());
    expect(plain.api.createOrder.mock.calls[0]?.[0].urgent).toBeUndefined();
  });

  it('an answer that lands after the person went to another page leaves them there, and the order is saved', async () => {
    atWidth('wide');
    let answer = () => {};
    const held = new Promise<void>((done) => {
      answer = done;
    });
    let saved: Promise<unknown> | undefined;
    const drawn = openApp('/orders/new', {
      as: LAN,
      language: 'vi',
      override: (spied, original) =>
        spied.createOrder.mockImplementation((request) => {
          const done = held.then(() => original.createOrder(request));
          saved = done;
          return done;
        }),
    });
    await filled();
    await user.click(await screen.findByRole('button', { name: words.orders.saveDraft }));
    await waitFor(() => expect(drawn.api.createOrder).toHaveBeenCalledOnce());
    await user.click(screen.getAllByRole('link', { name: words.nav.customers })[0]);
    const there = await screen.findByRole('heading', { level: 2, name: words.nav.customers });

    answer();
    await saved;
    await turns(20);

    expect(there.isConnected).toBe(true);
    expect(screen.queryByRole('heading', { level: 2, name: ordered })).toBeNull();
  });
});
