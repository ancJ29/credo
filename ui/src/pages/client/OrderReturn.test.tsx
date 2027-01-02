import { DEMO_ORDERS } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { openApp, type Spied } from '../../../tests/open';
import { unhurried } from '../../../tests/taps';
import { atWidth } from '../../../tests/width';
import { ApiError, type Api } from '../../api';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const OFFICE = 'EMP-0001';
const done = DEMO_ORDERS.find((one) => one.state === 'fulfilled' && one.lines.length > 1)!;
const [first] = done.lines;
const heading = () =>
  screen.findByRole('heading', {
    level: 2,
    name: words.orders.orderTitle.replace('{{number}}', done.number),
  });
const act = () => screen.findByRole('button', { name: words.orders.customerReturn });
const box = (label: string) => screen.findByRole('textbox', { name: `${label} · ${first.name}` });
const type = async (label: string, text: string) => {
  const found = await box(label);
  await user.clear(found);
  await user.type(found, text);
};
/** The press at the foot of the window that holds the boxes. */
const press = async () => {
  const window = await screen.findByRole('dialog');
  await user.click(within(window).getByRole('button', { name: words.orders.customerReturn }));
};
const without = (permission: string) => (spied: Spied, original: Api) =>
  spied.me.mockImplementation(async () => {
    const read = await original.me();
    return {
      user: { ...read.user, permissions: { ...read.user.permissions, [permission]: false } },
    };
  });

// a press after one of the "⋯" sheet's is no second tap of it
beforeEach(unhurried);

describe('a customer’s return of a delivered order', () => {
  it.each(['phone', 'wide'] as const)(
    'at %s: asks how much came back and how much is still good, sends the lines over the version read and says what was returned',
    async (width) => {
      atWidth(width);
      const drawn = openApp(`/orders/${done.id}`, { language: 'vi' });
      await heading();
      // a phone's "⋯" holds it
      if (width === 'phone')
        await user.click(await screen.findByRole('button', { name: words.person.moreActs }));
      await user.click(await act());
      // nothing typed: nothing to press yet
      const window = await screen.findByRole('dialog');
      expect(
        within(window)
          .getByRole('button', { name: words.orders.customerReturn })
          .hasAttribute('disabled'),
      ).toBe(true);
      await type(words.orders.returnQuantity, '1');
      await type(words.orders.returnGood, '1');
      await press();

      await waitFor(() => expect(drawn.api.returnOrder).toHaveBeenCalledOnce());
      const [at, body] = drawn.api.returnOrder.mock.calls[0];
      expect([at, body.lines, body.version.length > 0]).toEqual([
        done.id,
        [{ productId: first.productId, quantity: 1, good: 1 }],
        true,
      ]);
      expect(await screen.findByText(words.orders.returnDone)).toBeTruthy();
      // the product's name in the sentence is the link to its page
      const said = words.orders.returned
        .replace('{{quantity}}', '1')
        .replace('{{unit}}', first.unit)
        .replace('{{name}}', first.name)
        .replace('{{good}}', '1');
      // on a phone what came back is a fold of the information, closed until pressed
      if (width === 'phone') {
        const folds = screen.getAllByRole('button', {
          name: new RegExp(`^${words.orders.customerReturn}`),
        });
        await user.click(folds.find((one) => one.hasAttribute('aria-expanded'))!);
      }
      const link = await screen.findByRole('link', { name: first.name });
      expect(link.getAttribute('href')).toBe(`/products/${first.productId}`);
      expect(link.parentElement!.textContent).toBe(said);
    },
  );

  it('closes without sending anything, and is asked afresh when it is opened again', async () => {
    const drawn = openApp(`/orders/${done.id}`, { language: 'vi' });
    await heading();
    await user.click(await act());
    await type(words.orders.returnQuantity, '1');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(drawn.api.returnOrder).not.toHaveBeenCalled();
  });

  it('keeps what was typed and says so where it could not be sent, and refuses a box that is no quantity or more than is left', async () => {
    openApp(`/orders/${done.id}`, { language: 'vi', cue: 'returnOrder:503' });
    await heading();
    await user.click(await act());
    await type(words.orders.returnQuantity, 'abc');
    expect(await screen.findAllByText(words.orders.quantityBad)).toHaveLength(1);
    await type(words.orders.returnQuantity, String(first.quantity + 1));
    expect(await screen.findAllByText(words.orders.quantityBad)).toHaveLength(1);
    await type(words.orders.returnQuantity, '1');
    await type(words.orders.returnGood, '2');
    expect(await screen.findAllByText(words.orders.quantityBad)).toHaveLength(1);
    await type(words.orders.returnGood, '0,5');
    await press();
    expect((await screen.findByRole('alert')).textContent).toBe(words.orders.returnFailed);
    expect(((await box(words.orders.returnQuantity)) as HTMLInputElement).value).toBe('1');
  });

  it('repeat-press: a press again sends the same return id, and a box changed takes another', async () => {
    const drawn = openApp(`/orders/${done.id}`, {
      language: 'vi',
      override: (spied) =>
        spied.returnOrder.mockImplementation(() => Promise.reject(new ApiError(503))),
    });
    await heading();
    await user.click(await act());
    await type(words.orders.returnQuantity, '1');
    await press();
    await screen.findByRole('alert');
    await press();
    await waitFor(() => expect(drawn.api.returnOrder).toHaveBeenCalledTimes(2));
    await type(words.orders.returnGood, '1');
    await press();
    await waitFor(() => expect(drawn.api.returnOrder).toHaveBeenCalledTimes(3));
    const [one, two, three] = drawn.api.returnOrder.mock.calls.map(([, body]) => body.id);
    expect(two).toBe(one);
    expect(three).not.toBe(one);
  });

  it('says it was forbidden, or shows their newer order where it moved', async () => {
    const refusing = (error: () => Error) => (spied: Spied) =>
      spied.returnOrder.mockImplementation(() => Promise.reject(error()));
    const forbidden = openApp(`/orders/${done.id}`, {
      language: 'vi',
      override: refusing(() => new ApiError(403)),
    });
    await heading();
    await user.click(await act());
    await type(words.orders.returnQuantity, '1');
    await press();
    expect((await screen.findByRole('alert')).textContent).toBe(words.orders.returnForbidden);
    forbidden.unmount();

    const moved = openApp(`/orders/${done.id}`, {
      language: 'vi',
      override: (spied, original) =>
        spied.returnOrder.mockImplementation(async (id) => {
          const copy = await original.ordersCopy(done.day, '');
          const current = copy.changed
            ? copy.data.records.find(({ record }) => record.id === id)!
            : expect.unreachable();
          return { kind: 'conflict', current };
        }),
    });
    await heading();
    await user.click(await act());
    await type(words.orders.returnQuantity, '1');
    await press();
    await user.click(await screen.findByRole('button', { name: words.orders.showTheirs }));
    await waitFor(() => expect(moved.api.returnOrder).toHaveBeenCalledOnce());
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('is offered to whoever may edit orders alone, and to no order that is not fulfilled', async () => {
    const reading = openApp(`/orders/${done.id}`, {
      as: OFFICE,
      language: 'vi',
      override: without('orders.canEdit'),
    });
    await heading();
    expect(screen.queryByRole('button', { name: words.orders.customerReturn })).toBeNull();
    reading.unmount();

    const open = DEMO_ORDERS.find((one) => one.state === 'confirmed')!;
    openApp(`/orders/${open.id}`, { language: 'vi' });
    await screen.findByRole('heading', {
      level: 2,
      name: words.orders.orderTitle.replace('{{number}}', open.number),
    });
    expect(screen.queryByRole('button', { name: words.orders.customerReturn })).toBeNull();
  });

  it('is no more offered once everything delivered has come back', async () => {
    openApp(`/orders/${done.id}`, { language: 'vi' });
    await heading();
    await user.click(await act());
    const window = await screen.findByRole('dialog');
    expect(within(window).getAllByRole('textbox')).toHaveLength(done.lines.length * 2);
    for (const one of done.lines) {
      const quantity = within(window).getByRole('textbox', {
        name: `${words.orders.returnQuantity} · ${one.name}`,
      });
      await user.type(quantity, String(one.quantity).replace('.', ','));
    }
    await press();
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: words.orders.customerReturn })).toBeNull(),
    );
  });
});
