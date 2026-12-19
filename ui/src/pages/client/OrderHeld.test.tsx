import { DEMO_ORDERS, DEMO_TODAY } from '@credo/shared/demo';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { choose, named } from '../../../tests/choose';
import { changeCopy, openApp, type Spied } from '../../../tests/open';
import { atWidth } from '../../../tests/width';
import type { Api } from '../../api';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;

/** The give window's own press: the page's press under it has the same name, so it is read inside the window. */
const giveSubmit = () =>
  within(screen.getByRole('dialog', { name: words.orders.confirm })).getByRole<HTMLButtonElement>(
    'button',
    { name: words.orders.confirmSubmit },
  );
const giveSubmitLater = async () =>
  within(
    await screen.findByRole('dialog', { name: words.orders.confirm }),
  ).getByRole<HTMLButtonElement>('button', { name: words.orders.confirmSubmit });
const user = userEvent.setup({ delay: null });
const LAN = 'EMP-0001';
const DRIVER = 'Võ Thanh Tùng';
const draft = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.state === 'draft')!;
const unsent = DEMO_ORDERS.find((one) => one.state === 'confirmed' && one.request === null)!;

/** The company's staff as the page reads it, cut to the people named by code. */
const only =
  (...codes: string[]) =>
  (spied: Spied, original: Api) =>
    changeCopy(spied, original, (data) => ({
      ...data,
      people: data.people.filter(({ employee }) => codes.includes(employee.code)),
    }));
const pressConfirm = async () =>
  user.click(await screen.findByRole('button', { name: words.orders.confirm }));
const box = () => screen.findByRole<HTMLInputElement>('combobox', { name: words.orders.driver });
/** The give window opens below 1024 with no box and no act focused (`quiet`): no box's list over the day, no keyboard. The window's own cross may hold the focus. */
const nothingFocused = () => {
  const window = screen.getByRole('dialog');
  const on = document.activeElement;
  return (
    !on ||
    on === window ||
    !window.contains(on) ||
    on === within(window).getByRole('button', { name: words.parts.close })
  );
};

const turnTo = (width: 'wide' | 'phone') => {
  act(() => {
    atWidth(width);
  });
};

describe('the window that gives an order on a phone, with one person who can deliver', () => {
  it('holds her name in the box, opens with nothing focused and no list open', async () => {
    atWidth('phone');
    openApp(`/orders/${draft.id}`, {
      as: LAN,
      language: 'vi',
      bareFlow: true,
      override: only('EMP-0005'),
    });

    await user.click(await screen.findByRole('button', { name: words.orders.confirm }));
    const dialog = within(await screen.findByRole('dialog'));
    const submit = dialog.getByRole('button', { name: words.orders.confirmSubmit });

    expect((await box()).value).toBe(DRIVER);
    expect(nothingFocused()).toBe(true);
    expect(submit.hasAttribute('disabled')).toBe(false);
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('with two, the box is empty, "Giao" waits and nothing is focused, so no list opens', async () => {
    atWidth('phone');
    openApp(`/orders/${draft.id}`, {
      as: LAN,
      language: 'vi',
      bareFlow: true,
      override: only('EMP-0005', 'EMP-0006'),
    });

    await user.click(await screen.findByRole('button', { name: words.orders.confirm }));
    const dialog = within(await screen.findByRole('dialog'));

    expect((await box()).value).toBe('');
    expect(nothingFocused()).toBe(true);
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(
      dialog.getByRole('button', { name: words.orders.confirmSubmit }).hasAttribute('disabled'),
    ).toBe(true);
  });

  it('with nobody who can deliver, says so', async () => {
    atWidth('phone');
    openApp(`/orders/${draft.id}`, { as: LAN, language: 'vi', bareFlow: true, noDrivers: true });

    await user.click(await screen.findByRole('button', { name: words.orders.confirm }));

    expect(await screen.findByText(words.orders.noDrivers)).toBeTruthy();
  });

  it('is let go by hand once the held name is typed over, and "Giao" waits', async () => {
    atWidth('phone');
    openApp(`/orders/${draft.id}`, {
      as: LAN,
      language: 'vi',
      bareFlow: true,
      override: only('EMP-0005'),
    });
    await user.click(await screen.findByRole('button', { name: words.orders.confirm }));
    const dialog = within(await screen.findByRole('dialog'));
    const driver = await box();

    await user.type(driver, 'x');

    expect(driver.value).toBe(`${DRIVER}x`);
    await waitFor(() =>
      expect(
        dialog.getByRole('button', { name: words.orders.confirmSubmit }).hasAttribute('disabled'),
      ).toBe(true),
    );
  });

  it('"Giao" pressed with the answer held back, then refused: no list opens over the day and the focus is not in the driver\'s box', async () => {
    atWidth('phone');
    const answer: { release?: () => void } = {};
    const drawn = openApp(`/orders/${draft.id}`, {
      as: LAN,
      language: 'vi',
      bareFlow: true,
      cue: 'confirmOrder:503',
      override: (spied, original) => {
        only('EMP-0005')(spied, original);
        spied.confirmOrder.mockImplementationOnce(async (...call) => {
          await new Promise<void>((release) => (answer.release = release));
          return await original.confirmOrder(...call);
        });
      },
    });
    await user.click(await screen.findByRole('button', { name: words.orders.confirm }));
    const dialog = within(await screen.findByRole('dialog'));
    const submit = dialog.getByRole('button', { name: words.orders.confirmSubmit });
    expect(nothingFocused()).toBe(true);

    await user.click(submit);

    await waitFor(() => expect(drawn.api.confirmOrder).toHaveBeenCalledOnce());
    await waitFor(() => expect(submit.hasAttribute('disabled')).toBe(true));
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(document.activeElement).not.toBe(await box());
    answer.release!();
    expect((await dialog.findByRole('alert')).textContent).toContain(words.orders.stepFailed);
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(document.activeElement).not.toBe(await box());
  });

  it('the day cleared: the focus stays in the day and the list of drivers stays shut', async () => {
    atWidth('phone');
    openApp(`/orders/${draft.id}`, {
      as: LAN,
      language: 'vi',
      bareFlow: true,
      override: only('EMP-0005'),
    });
    await user.click(await screen.findByRole('button', { name: words.orders.confirm }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(nothingFocused()).toBe(true);
    const day = dialog.getByLabelText<HTMLInputElement>(words.orders.sendDay);
    await user.click(day);

    await user.clear(day);

    await waitFor(() =>
      expect(
        dialog.getByRole('button', { name: words.orders.confirmSubmit }).hasAttribute('disabled'),
      ).toBe(true),
    );
    expect(document.activeElement).toBe(day);
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('with two, a window opened again with the driver already chosen opens with nothing focused, no list over the day', async () => {
    atWidth('phone');
    openApp(`/orders/${draft.id}`, {
      as: LAN,
      language: 'vi',
      bareFlow: true,
      override: only('EMP-0005', 'EMP-0006'),
    });
    await user.click(await screen.findByRole('button', { name: words.orders.confirm }));
    const first = within(await screen.findByRole('dialog'));
    await choose(user, await box(), named(DRIVER));
    await user.click(first.getByRole('button', { name: words.parts.close }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await user.click(await screen.findByRole('button', { name: words.orders.confirm }));

    const again = within(await screen.findByRole('dialog'));
    const submit = again.getByRole('button', { name: words.orders.confirmSubmit });
    expect((await box()).value).toBe(DRIVER);
    expect(submit.hasAttribute('disabled')).toBe(false);
    expect(nothingFocused()).toBe(true);
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('holds the same person for "Giao lại đơn này"', async () => {
    atWidth('phone');
    openApp(`/orders/${unsent.id}`, {
      as: LAN,
      language: 'vi',
      bareFlow: true,
      override: only('EMP-0005'),
    });

    await user.click(await screen.findByRole('button', { name: words.orders.sendAgain }));
    await screen.findByRole('dialog');

    expect((await box()).value).toBe(DRIVER);
  });
});

describe('the dialog of an order from 768, with one person who can deliver', () => {
  it('holds her name in the box and "Giao" ready, the focus on "Giao" and not in the box', async () => {
    atWidth('wide');
    openApp(`/orders/${draft.id}`, {
      as: LAN,
      language: 'vi',
      bareFlow: true,
      override: only('EMP-0005'),
    });
    await pressConfirm();

    const driver = await box();

    expect(driver.value).toBe(DRIVER);
    expect(giveSubmit().hasAttribute('disabled')).toBe(false);
    await waitFor(() => expect(document.activeElement).toBe(giveSubmit()));
    expect(document.activeElement).not.toBe(driver);
  });

  it('keeps the same person across a turn of the window over 768, untouched and chosen', async () => {
    atWidth('wide');
    openApp(`/orders/${draft.id}`, {
      as: LAN,
      language: 'vi',
      bareFlow: true,
      override: only('EMP-0005'),
    });
    await pressConfirm();
    expect((await box()).value).toBe(DRIVER);

    // a turn of the window closes the dialog; the person held comes back with the press
    turnTo('phone');
    turnTo('wide');
    await pressConfirm();

    expect((await box()).value).toBe(DRIVER);
  });

  it('keeps a choice made among two across the same turn', async () => {
    atWidth('wide');
    openApp(`/orders/${draft.id}`, {
      as: LAN,
      language: 'vi',
      bareFlow: true,
      override: only('EMP-0005', 'EMP-0006'),
    });
    await pressConfirm();
    await user.click(await box());
    await user.click(await screen.findByRole('option', { name: new RegExp(`^${DRIVER}`) }));

    turnTo('phone');
    turnTo('wide');
    await pressConfirm();

    expect((await box()).value).toBe(DRIVER);
  });
});
