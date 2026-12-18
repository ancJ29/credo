import { DEMO_ORDERS, DEMO_PRODUCTS, DEMO_TODAY } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { choose, named } from '../../../tests/choose';
import { docIn } from '../../../tests/lists';
import { openApp, type Spied } from '../../../tests/open';
import { changeOrders } from '../../../tests/orders';
import { atWidth, hideByWidthNow, type Width } from '../../../tests/width';
import type { Api } from '../../api';
import { DICTIONARIES } from '../../i18n';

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
  (refused: 'confirmOrder' | 'cancelOrder', ...rights: string[]) =>
  (api: Spied, original: Api) =>
    api.me.mockImplementation(async () => {
      const read = await original.me();
      if (api[refused].mock.calls.length === 0) return read;
      const permissions = { ...read.user.permissions };
      for (const right of rights) Reflect.set(permissions, right, false);
      return { user: { ...read.user, permissions } };
    });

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
      if (width === 'phone')
        await user.click(await screen.findByRole('button', { name: vi.person.edit }));

      const note = await screen.findByText(vi.orders.productGone.replace('{{code}}', gone.code));
      expect(note).toBeTruthy();
      const remove = screen.getByRole('button', {
        name: vi.orders.removeLine.replace('{{name}}', gone.name),
      });
      await user.click(remove);
      await waitFor(() => expect(screen.queryByText(note.textContent ?? '')).toBeNull());
      // the form holds no line now: another product is added so that the draft can be saved
      const other = DEMO_PRODUCTS[2];
      await choose(
        user,
        screen.getByLabelText(new RegExp(`^${vi.orders.product}`), { selector: 'input' }),
        named(other.name),
      );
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
  it.each(['rows', 'wide'] as const)(
    'at %s: a confirm refused, the person’s rights read again hold neither right, and the page still says the send is not allowed',
    async (width) => {
      atWidth(width);
      openApp(at(draftToday), {
        as: LAN,
        language: 'vi',
        cue: 'confirmOrder:403',
        override: losing('confirmOrder', 'orders.canEdit', 'orders.canDelete'),
      });
      await heading();
      await screen.findByRole('button', { name: vi.orders.saveDraft });
      await choose(
        user,
        await screen.findByRole('combobox', { name: vi.orders.driver }),
        named(DRIVER),
      );

      await user.click(await screen.findByRole('button', { name: vi.orders.confirmSubmit }));

      const alert = await screen.findByRole('alert');
      expect(alert.textContent).toBe(vi.orders.sendForbidden);
      await waitFor(() =>
        expect(screen.queryByRole('button', { name: vi.orders.confirmSubmit })).toBeNull(),
      );
      expect(screen.getAllByText(vi.orders.sendForbidden)).toHaveLength(1);
      expect(screen.getByRole('alert').textContent).toBe(vi.orders.sendForbidden);
    },
  );

  it.each(['rows', 'wide'] as const)(
    'at %s: a cancel refused, the person’s rights read again hold neither right, and the page still says the cancel is not allowed',
    async (width) => {
      atWidth(width);
      openApp(at(draftToday), {
        as: LAN,
        language: 'vi',
        cue: 'cancelOrder:403',
        override: losing('cancelOrder', 'orders.canEdit', 'orders.canDelete'),
      });
      await heading();
      await screen.findByRole('button', { name: vi.orders.saveDraft });
      await user.click(await screen.findByRole('button', { name: vi.orders.cancelOrder }));

      await user.click(await screen.findByRole('radio', { name: vi.orders.reasonChangedMind }));
      await user.click(
        await screen.findByRole('button', {
          name: vi.orders.cancelOrderConfirm.replace('{{number}}', draftToday.number),
        }),
      );

      const alert = await screen.findByRole('alert');
      expect(alert.textContent).toBe(vi.orders.cancelOrderForbidden);
      await waitFor(() =>
        expect(screen.queryByRole('button', { name: vi.orders.cancelOrder })).toBeNull(),
      );
      expect(screen.getAllByText(vi.orders.cancelOrderForbidden)).toHaveLength(1);
    },
  );

  it('on a phone: a confirm refused closes its dialog, and the page still says the send is not allowed', async () => {
    atWidth('phone');
    openApp(at(draftToday), {
      as: LAN,
      language: 'vi',
      cue: 'confirmOrder:403',
      override: losing('confirmOrder', 'orders.canEdit', 'orders.canDelete'),
    });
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
    expect(screen.getAllByText(vi.orders.sendForbidden)).toHaveLength(1);
  });

  it('on a phone: a cancel refused, the page still says the cancel is not allowed', async () => {
    atWidth('phone');
    openApp(at(draftToday), {
      as: LAN,
      language: 'vi',
      cue: 'cancelOrder:403',
      override: losing('cancelOrder', 'orders.canEdit', 'orders.canDelete'),
    });
    await heading();
    await user.click(await screen.findByRole('button', { name: vi.parts.dangerZone }));
    await user.click(await screen.findByRole('button', { name: vi.orders.cancelOrder }));
    await user.click(await screen.findByRole('radio', { name: vi.orders.reasonChangedMind }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: vi.orders.cancelOrderConfirm.replace('{{number}}', draftToday.number),
      }),
    );

    expect((await screen.findByRole('alert')).textContent).toBe(vi.orders.cancelOrderForbidden);
    expect(screen.getAllByText(vi.orders.cancelOrderForbidden)).toHaveLength(1);
  });
});
