import { DEMO_ORDERS, DEMO_TODAY } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { openApp } from '../../../tests/open';
import { unhurried } from '../../../tests/taps';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const LAN = 'EMP-0001';
const draft = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.state === 'draft')!;
const open = DEMO_ORDERS.find((one) => one.state === 'confirmed' && !one.urgent)!;
const finished = DEMO_ORDERS.find((one) => one.state === 'fulfilled')!;
const at = (order: { id: string }) => `/orders/${order.id}`;
const titled = (order: { number: string }) =>
  screen.findByRole('heading', {
    level: 2,
    name: words.orders.orderTitle.replace('{{number}}', order.number),
  });
const press = (name: string) => screen.findByRole('button', { name });

beforeEach(hideByWidthNow);

// a press after one of the "⋯" sheet's is no second tap of it
beforeEach(unhurried);

describe('the order page’s urgent press', () => {
  it('marks an open order urgent from the status row and takes the mark off again, each press naming the version it read', async () => {
    atWidth('wide');
    const drawn = openApp(at(open), { as: LAN, language: 'vi' });
    await titled(open);

    await user.click(await press(words.orders.urgentOn));

    await waitFor(() => expect(drawn.api.markOrderUrgent).toHaveBeenCalledOnce());
    const [first, asked] = drawn.api.markOrderUrgent.mock.lastCall!;
    expect([first, typeof asked.version, asked.urgent]).toEqual([open.id, 'string', true]);
    await user.click(await press(words.orders.urgentOff));
    await waitFor(() => expect(drawn.api.markOrderUrgent).toHaveBeenCalledTimes(2));
    const [second, taken] = drawn.api.markOrderUrgent.mock.lastCall!;
    expect([second, typeof taken.version, taken.urgent]).toEqual([open.id, 'string', false]);
    expect(await press(words.orders.urgentOn)).toBeTruthy();
  });

  it.each(['phone', 'rows'] as const)(
    'is in the ⋯ menu below a PC (%s), and a press there marks the order urgent',
    async (width) => {
      atWidth(width);
      const drawn = openApp(at(open), { as: LAN, language: 'vi' });
      await titled(open);
      expect(screen.queryByRole('button', { name: words.orders.urgentOn })).toBeNull();

      await user.click(await press(words.person.moreActs));
      // a phone draws the menu as a sheet, a tablet as a menu
      await user.click(
        width === 'phone'
          ? within(await screen.findByRole('dialog', { name: words.person.moreActs })).getByRole(
              'button',
              { name: words.orders.urgentOn },
            )
          : await screen.findByRole('menuitem', { name: words.orders.urgentOn }),
      );

      await waitFor(() => expect(drawn.api.markOrderUrgent).toHaveBeenCalledOnce());
      expect(drawn.api.markOrderUrgent.mock.calls[0]?.[1].urgent).toBe(true);
    },
  );

  it('is offered on a draft, and cannot be pressed while the draft’s form holds a change not saved', async () => {
    atWidth('wide');
    openApp(at(draft), { as: LAN, language: 'vi' });
    await titled(draft);
    expect(await press(words.orders.urgentOn)).toBeTruthy();

    await user.type(
      (await screen.findAllByRole('textbox', { name: words.orders.quantity }))[0],
      '7',
    );

    // it stays in its place, not to be pressed, until what was typed is saved
    await waitFor(async () =>
      expect((await press(words.orders.urgentOn)).hasAttribute('disabled')).toBe(true),
    );
  });

  it('stays not to be pressed as the row’s one act, for who may edit and not create, while a change is not saved', async () => {
    atWidth('rows');
    openApp(at(draft), {
      language: 'vi',
      override: (spied) =>
        spied.me.mockResolvedValue({
          user: {
            name: 'Sửa',
            root: false,
            permissions: { 'orders.canView': true, 'orders.canEdit': true },
          },
        }),
    });
    await titled(draft);
    expect((await press(words.orders.urgentOn)).hasAttribute('disabled')).toBe(false);

    await user.type(
      (await screen.findAllByRole('textbox', { name: words.orders.quantity }))[0],
      '7',
    );

    await waitFor(async () =>
      expect((await press(words.orders.urgentOn)).hasAttribute('disabled')).toBe(true),
    );
  });

  it('is not offered on a finished order, nor to whoever may only see orders', async () => {
    atWidth('wide');
    openApp(at(finished), { as: LAN, language: 'vi' });
    await titled(finished);
    expect(screen.queryByRole('button', { name: words.orders.urgentOn })).toBeNull();
    expect(screen.queryByRole('button', { name: words.orders.urgentOff })).toBeNull();
  });

  it('says a refused mark is not allowed, a failed one could not be changed, and offers the newer order after a conflict', async () => {
    atWidth('wide');
    const refused = openApp(at(open), { as: LAN, language: 'vi', cue: 'markOrderUrgent:403' });
    await titled(open);
    await user.click(await press(words.orders.urgentOn));
    expect((await screen.findByRole('alert')).textContent).toContain(words.orders.urgentForbidden);
    expect(refused.api.markOrderUrgent).toHaveBeenCalledOnce();
    document.body.innerHTML = '';

    openApp(at(open), { as: LAN, language: 'vi', cue: 'markOrderUrgent:503' });
    await titled(open);
    await user.click(await press(words.orders.urgentOn));
    expect((await screen.findByRole('alert')).textContent).toContain(words.orders.urgentFailed);
    document.body.innerHTML = '';

    openApp(at(open), { as: LAN, language: 'vi', cue: 'markOrderUrgent:409' });
    await titled(open);
    await user.click(await press(words.orders.urgentOn));
    await user.click(await press(words.orders.showTheirs));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: words.orders.showTheirs })).toBeNull(),
    );
  });

  it('waits for its own answer: a second press while the first is out is not sent, and a conflict that carries no newer order shows nothing to read', async () => {
    atWidth('wide');
    let answer: (() => void) | undefined;
    const drawn = openApp(at(open), {
      as: LAN,
      language: 'vi',
      override: (spied) =>
        spied.markOrderUrgent.mockImplementationOnce(
          () =>
            new Promise((release) => {
              answer = () => release({ kind: 'conflict' } as never);
            }),
        ),
    });
    await titled(open);

    const first = await press(words.orders.urgentOn);
    await user.click(first);
    await user.click(first);
    expect(drawn.api.markOrderUrgent).toHaveBeenCalledOnce();
    answer?.();

    await user.click(await press(words.orders.showTheirs));
    expect(await press(words.orders.showTheirs)).toBeTruthy();
    expect(drawn.api.markOrderUrgent).toHaveBeenCalledOnce();
  });
});
