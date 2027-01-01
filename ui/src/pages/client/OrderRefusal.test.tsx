import { DEMO_ORDERS, DEMO_PRODUCTS, DEMO_TODAY } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { choose, named } from '../../../tests/choose';
import { pickRow } from '../../../tests/pickSheet';
import { docIn } from '../../../tests/lists';
import { openApp, type Spied } from '../../../tests/open';
import { changeOrders } from '../../../tests/orders';
import { atWidth, hideByWidthNow, type Width } from '../../../tests/width';
import type { Api } from '../../api';
import { DICTIONARIES } from '../../i18n';
import { unhurried } from '../../../tests/taps';

const vi = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const LAN = 'EMP-0001';
const draftToday = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.state === 'draft')!;
const at = (order: { day: string; id: string }) => `/orders/${order.id}`;
const heading = () =>
  screen.findByRole('heading', {
    level: 2,
    name: vi.orders.orderTitle.replace('{{number}}', draftToday.number),
  });
const DRIVER = 'Đặng Hoài Nam';

beforeEach(hideByWidthNow);

/** Whoever reads the person again after `refused` ran holds none of `rights`: what a real refusal means. */
const losing =
  (refused: 'sendOrder' | 'cancelOrder', ...rights: string[]) =>
  (api: Spied, original: Api) =>
    api.me.mockImplementation(async () => {
      const read = await original.me();
      if (api[refused].mock.calls.length === 0) return read;
      const permissions = { ...read.user.permissions };
      for (const right of rights) Reflect.set(permissions, right, false);
      return { user: { ...read.user, permissions } };
    });

// a test presses faster than a hand: a foot's second tap is held off
beforeEach(unhurried);

describe('a draft that names a product deleted since', () => {
  const gone = draftToday.lines[0];
  const widths: Width[] = ['phone', 'rows', 'wide'];

  it.each(widths)(
    'at %s: the line is drawn from the draft’s own line with its words and its remove, and the draft saves without it',
    async (width) => {
      atWidth(width);
      const { api } = openApp(at(draftToday), {
        language: 'vi',
        override: (spied, original) => {
          const deleted = docIn(original, 'products', gone.productId).then(({ v }) =>
            original.deleteProduct(gone.productId, v),
          );
          changeOrders(spied, original, (doc) => doc, deleted);
        },
      });
      await heading();
      if (width === 'phone') {
        // the phone's draft is read first: its edit is in the ⋯ menu
        await user.click(await screen.findByRole('button', { name: vi.person.moreActs }));
        await user.click(await screen.findByRole('button', { name: vi.orders.correct }));
        // the form is two folds on a phone
        for (const title of [vi.orders.details, vi.orders.lines]) {
          await user.click(await screen.findByRole('button', { name: named(title) }));
        }
      }

      const note = await screen.findByText(vi.orders.productGone.replace('{{code}}', gone.code));
      expect(note).toBeTruthy();
      const remove = await screen.findByRole('button', {
        name: vi.orders.removeLine.replace('{{name}}', gone.name),
      });
      await user.click(remove);
      await waitFor(() => expect(screen.queryByText(note.textContent ?? '')).toBeNull());
      // the form holds no line now: another product is added so that the draft can be saved
      const other = DEMO_PRODUCTS[2];
      if (width === 'phone') {
        // the product's press, not the fold of the same word
        const press = screen
          .getAllByRole('button', { name: named(vi.orders.lines) })
          .find((one) => one.getAttribute('aria-haspopup') === 'dialog')!;
        await user.click(press);
        const sheet = await screen.findByRole('dialog', { name: vi.orders.product });
        await user.click(await within(sheet).findByRole('radio', { name: named(other.name) }));
      } else {
        await choose(
          user,
          screen.getByLabelText(new RegExp(`^${vi.orders.product}`), { selector: 'input' }),
          named(other.name),
        );
      }
      await user.click(screen.getByRole('button', { name: vi.orders.addLine }));
      await user.click(screen.getByRole('button', { name: vi.orders.saveDraft }));

      await waitFor(() => expect(api.saveOrder).toHaveBeenCalledOnce());
      expect(api.saveOrder.mock.calls[0][1].lines).toEqual([{ productId: other.id, quantity: 1 }]);
      expect(await screen.findByText(vi.orders.done.saved)).toBeTruthy();
      expect(screen.queryByText(vi.orders.productGone.replace('{{code}}', gone.code))).toBeNull();
    },
  );
});

describe('a refused step says so at the page’s level once the right is gone', () => {
  it.each(['phone', 'rows', 'wide'] as const)(
    'at %s: a confirm refused closes its dialog, the person’s rights read again hold neither right, and the page still says the send is not allowed',
    async (width) => {
      atWidth(width);
      openApp(at(draftToday), {
        as: LAN,
        language: 'vi',
        confirmed: true,
        cue: 'sendOrder:403',
        override: losing('sendOrder', 'orders.canEdit', 'orders.canDelete'),
      });
      await heading();
      await user.click(await screen.findByRole('button', { name: vi.orders.confirm }));
      const dialog = await screen.findByRole('dialog');
      if (width === 'phone') await pickRow(user, vi.orders.driver, named(DRIVER));
      else {
        await choose(
          user,
          await within(dialog).findByRole('combobox', { name: vi.orders.driver }),
          named(DRIVER),
        );
      }

      await user.click(within(dialog).getByRole('button', { name: vi.orders.confirmSubmit }));

      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      const alert = await screen.findByRole('alert');
      expect(alert.textContent).toBe(vi.orders.sendForbidden);
      expect(screen.queryByRole('button', { name: vi.orders.confirm })).toBeNull();
      expect(screen.getAllByText(vi.orders.sendForbidden)).toHaveLength(1);
    },
  );

  it.each(['phone', 'rows', 'wide'] as const)(
    'at %s: a cancel refused, the person’s rights read again hold neither right, and the page still says the cancel is not allowed',
    async (width) => {
      atWidth(width);
      openApp(at(draftToday), {
        as: LAN,
        language: 'vi',
        confirmed: true,
        cue: 'cancelOrder:403',
        override: losing('cancelOrder', 'orders.canEdit', 'orders.canDelete'),
      });
      await heading();
      await user.click(await screen.findByRole('button', { name: vi.orders.cancelOrder }));

      await user.click(await screen.findByRole('radio', { name: vi.orders.reasonChangedMind }));
      // the last press is the act alone; the question above it names the order
      const ask = await screen.findByRole('dialog');
      expect(ask.textContent).toContain(draftToday.number);
      await user.click(within(ask).getByRole('button', { name: vi.orders.cancelOrder }));

      const alert = await screen.findByRole('alert');
      expect(alert.textContent).toBe(vi.orders.cancelOrderForbidden);
      await waitFor(() =>
        expect(screen.queryByRole('button', { name: vi.orders.cancelOrder })).toBeNull(),
      );
      expect(screen.getAllByText(vi.orders.cancelOrderForbidden)).toHaveLength(1);
    },
  );

  it('closes a give the server refused, says so on the page, and opens the give again at the next press', async () => {
    atWidth('wide');
    openApp(at(draftToday), { as: LAN, language: 'vi', confirmed: true, cue: 'sendOrder:403' });
    await heading();
    await user.click(await screen.findByRole('button', { name: vi.orders.confirm }));
    const dialog = await screen.findByRole('dialog');
    await choose(
      user,
      await within(dialog).findByRole('combobox', { name: vi.orders.driver }),
      named(DRIVER),
    );
    await user.click(within(dialog).getByRole('button', { name: vi.orders.confirmSubmit }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect((await screen.findByRole('alert')).textContent).toBe(vi.orders.sendForbidden);
    await user.click(screen.getByRole('button', { name: vi.orders.confirm }));
    expect(await screen.findByRole('dialog')).toBeTruthy();
    expect(screen.queryByText(vi.orders.sendForbidden)).toBeNull();
  });
});
