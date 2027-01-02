import { DEMO_ORDERS } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { named } from '../../../tests/choose';
import { openApp } from '../../../tests/open';
import { unhurried } from '../../../tests/taps';
import { atWidth, hideByWidthNow, type Width } from '../../../tests/width';
import { ApiError } from '../../api';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const LAN = 'EMP-0001';
const unsent = DEMO_ORDERS.find((one) => one.state === 'confirmed' && one.request === null)!;
const REOPEN = 'Chuyển về nháp';

// a press after one of the "⋯" sheet's is no second tap of it
beforeEach(unhurried);
beforeEach(hideByWidthNow);

/** The page's "⋯" menu, opened at a width: a phone's is a sheet of buttons, the others' a menu of items. */
const menuOf = async (width: Width) => {
  await user.click(await screen.findByRole('button', { name: words.person.moreActs }));
  return width === 'phone'
    ? within(await screen.findByRole('dialog', { name: words.person.moreActs }))
    : within(await screen.findByRole('menu'));
};

describe('an order taken back to draft from the page’s “⋯” menu', () => {
  it.each(['phone', 'wide'] as const)(
    'at %s: the menu holds “Chuyển về nháp”, never a button of the status row; its press asks once, and a yes moves the order back',
    async (width) => {
      atWidth(width);
      const drawn = openApp(`/orders/${unsent.id}`, { as: LAN, language: 'vi' });
      await screen.findByRole('heading', {
        level: 2,
        name: words.orders.orderTitle.replace('{{number}}', unsent.number),
      });
      expect(screen.queryByRole('button', { name: REOPEN })).toBeNull();

      const menu = await menuOf(width);
      await user.click(menu.getByRole(width === 'phone' ? 'button' : 'menuitem', { name: REOPEN }));

      const ask = within(await screen.findByRole('dialog', { name: named(REOPEN) }));
      expect(ask.getByText(words.orders.reopenText)).toBeTruthy();
      // the question says which order it asks about
      expect(ask.getByText(unsent.number, { exact: false })).toBeTruthy();
      expect(drawn.api.reopenOrder).not.toHaveBeenCalled();
      await user.click(ask.getByRole('button', { name: REOPEN }));
      await waitFor(() => expect(drawn.api.reopenOrder).toHaveBeenCalledOnce());
      expect(await screen.findByText(words.orders.done.reopened)).toBeTruthy();
    },
  );

  it('asks again at the next press of the menu’s item, and a “Giữ nguyên” leaves the order as it is', async () => {
    atWidth('wide');
    const drawn = openApp(`/orders/${unsent.id}`, { as: LAN, language: 'vi', confirmed: true });
    await screen.findByRole('heading', {
      level: 2,
      name: words.orders.orderTitle.replace('{{number}}', unsent.number),
    });

    for (const _ of [1, 2]) {
      const menu = await menuOf('wide');
      await user.click(menu.getByRole('menuitem', { name: REOPEN }));
      const ask = within(await screen.findByRole('dialog', { name: named(REOPEN) }));
      await user.click(ask.getByRole('button', { name: words.orders.keepAsIs }));
      await waitFor(() => expect(screen.queryByRole('dialog', { name: named(REOPEN) })).toBeNull());
    }

    expect(drawn.api.reopenOrder).not.toHaveBeenCalled();
  });

  it('says the order may not be taken back where the server refuses it as forbidden', async () => {
    atWidth('wide');
    openApp(`/orders/${unsent.id}`, {
      as: LAN,
      language: 'vi',
      override: (spied) => spied.reopenOrder.mockRejectedValue(new ApiError(403)),
    });
    await screen.findByRole('heading', {
      level: 2,
      name: words.orders.orderTitle.replace('{{number}}', unsent.number),
    });

    const menu = await menuOf('wide');
    await user.click(menu.getByRole('menuitem', { name: REOPEN }));
    await user.click(
      within(await screen.findByRole('dialog', { name: named(REOPEN) })).getByRole('button', {
        name: REOPEN,
      }),
    );

    expect(await screen.findByText(words.orders.reopenForbidden)).toBeTruthy();
  });
});
